using System.Globalization;
using Bms.Contracts;
using Bms.Core.Estimation;
using Bms.Core.Models;
using Bms.Core.Parameters;
using Bms.Core.Protection;

namespace Bms.Core.Simulation;

/// <summary>
/// Sabit adimli, deterministik paket simulatoru (SIM kipi). Her adimda: seri gruplarin
/// Rint gerilimi; olcum periyodunda master kart olcum zinciri ornegi; koruma periyodunda
/// yazilim korumasi. Koruma tetiklenince kontaktor acilir ve paket akimi sifirlanir.
/// Hucre/grup gerilimi olcum zinciri raporda secilmedigi icin koruma grup gerilimini ideal okur;
/// akim korumasi olculen (ADC'den geri hesaplanan) akimi kullanir.
/// </summary>
public sealed class PackSimulator(PackDefinition pack, OcvCurve ocv)
{
    public TelemetryRecording Run(Scenario scenario, BmsSettings? settings = null)
    {
        if (scenario.Dt_s <= 0 || scenario.OutputEvery < 1)
        {
            throw new ArgumentException("Adim pozitif ve OutputEvery >= 1 olmali.", nameof(scenario));
        }

        var config = BmsConfiguration.Create(pack, settings);
        var measureEvery = BmsConfiguration.StepsPer(config.Settings.MeasurementPeriod_s, scenario.Dt_s, "Olcum periyodu");
        var protectEvery = BmsConfiguration.StepsPer(config.Settings.ProtectionPeriod_s, scenario.Dt_s, "Koruma periyodu");

        var model = new RintGroupModel(ocv, config.Pack.Parameters.Value(ParameterNames.CellR0_Ohm), config.Pack.Parallel);
        var groups = Enumerable.Range(0, config.Pack.Series)
            .Select(_ => new CoulombCounter(config.Pack.GroupCapacity_Ah, scenario.InitialSoc))
            .ToArray();
        var protection = new SoftwareProtection(config.Limits, config.Settings.ProtectionEnabled);

        var sessionId = DeterministicSessionId(scenario, config.Settings);
        var recording = new TelemetryRecording(sessionId, DataSource.Sim);
        var steps = (long)Math.Round(scenario.Profile.Duration_s / scenario.Dt_s);
        var voltages = new double[groups.Length];
        MeasuredValues? measured = null;
        double? conditionAt = null;
        long seq = 0;

        for (long k = 0; k <= steps; k++)
        {
            // t = k*dt carpimla hesaplanir; toplama ile biriken yuvarlama hatasi olusmaz.
            var t = k * scenario.Dt_s;
            var demanded = k < steps ? scenario.Profile.At(t) : 0.0;
            var current = protection.ContactorClosed ? demanded : 0.0;
            Voltages(groups, model, current, voltages);

            if (conditionAt is null && SoftwareProtection.Check(config.Limits, voltages.Max(), voltages.Min(), current) != ProtectionFault.None)
            {
                conditionAt = t;
            }

            if (k % measureEvery == 0)
            {
                measured = config.Chain.Sample(t, voltages.Sum(), current);
            }

            if (k % protectEvery == 0 && measured is not null && protection.ContactorClosed)
            {
                protection.Evaluate(t, voltages.Max(), voltages.Min(), measured.PackCurrent_A);
                if (!protection.ContactorClosed)
                {
                    current = 0.0;
                    Voltages(groups, model, current, voltages);
                }
            }

            if (k % scenario.OutputEvery == 0 || k == steps)
            {
                var status = new ProtectionStatus(protection.Enabled, protection.ContactorClosed, protection.Fault, conditionAt, protection.TripAt_s);
                recording.Append(new TelemetryFrame(
                    SchemaInfo.Version,
                    sessionId,
                    DataSource.Sim,
                    seq++,
                    t,
                    voltages.Sum(),
                    current,
                    groups.Average(g => g.Soc),
                    [.. voltages],
                    measured,
                    status));
            }

            if (k < steps)
            {
                foreach (var g in groups)
                {
                    g.Step(current, scenario.Dt_s);
                }
            }
        }

        return recording;
    }

    private static void Voltages(CoulombCounter[] groups, RintGroupModel model, double current, double[] into)
    {
        for (var i = 0; i < groups.Length; i++)
        {
            into[i] = model.TerminalVoltage(groups[i].Soc, current);
        }
    }

    private static Guid DeterministicSessionId(Scenario s, BmsSettings b)
    {
        var key = string.Create(
            CultureInfo.InvariantCulture,
            $"{s.Name}|{s.Dt_s:R}|{s.InitialSoc:R}|{s.Seed}|{s.Profile.Duration_s:R}|{b}");
        var bytes = System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(key));
        return new Guid(bytes.AsSpan(0, 16));
    }
}
