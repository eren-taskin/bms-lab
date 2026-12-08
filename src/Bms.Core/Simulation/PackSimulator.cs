using System.Globalization;
using Bms.Contracts;
using Bms.Core.Control;
using Bms.Core.Estimation;
using Bms.Core.Models;
using Bms.Core.Parameters;
using Bms.Core.Protection;

namespace Bms.Core.Simulation;

/// <summary>
/// Sabit adimli, deterministik paket simulatoru. Her adimda: seri gruplarin Rint gerilimi,
/// kontrolcunun karari (C# referans ya da kullanicinin firmware'i), kontaktor durumuna gore akim.
/// Esigin gercekte asildigi an kontrolcuden bagimsiz izlenir; algilama gecikmesi buradan cikar.
/// </summary>
public sealed class PackSimulator(PackDefinition pack, OcvCurve ocv)
{
    /// <summary>C# referans kontrolcuyle (SIM) kosar.</summary>
    public TelemetryRecording Run(Scenario scenario, BmsSettings? settings = null)
    {
        Validate(scenario);
        var config = BmsConfiguration.Create(pack, settings);
        using var controller = new ReferenceController(config, scenario.Dt_s);
        return Run(scenario, config, controller, string.Empty);
    }

    /// <summary>Verilen kontrolcuyle kosar. sessionSalt oturum kimligini ayirt eder (ayar, firmware ozeti).</summary>
    public TelemetryRecording Run(Scenario scenario, BmsConfiguration config, IBmsController controller, string sessionSalt)
    {
        Validate(scenario);
        var model = new RintGroupModel(ocv, config.Pack.Parameters.Value(ParameterNames.CellR0_Ohm), config.Pack.Parallel);
        var groups = Enumerable.Range(0, config.Pack.Series)
            .Select(_ => new CoulombCounter(config.Pack.GroupCapacity_Ah, scenario.InitialSoc))
            .ToArray();

        var sessionId = DeterministicSessionId(scenario, config.Settings, controller.Source, sessionSalt);
        var recording = new TelemetryRecording(sessionId, controller.Source);
        var steps = (long)Math.Round(scenario.Profile.Duration_s / scenario.Dt_s);
        var voltages = new double[groups.Length];
        var contactor = controller.InitialContactorClosed;
        var lastCurrent = 0.0;
        double? conditionAt = null;
        long seq = 0;

        for (long k = 0; k <= steps; k++)
        {
            // t = k*dt carpimla hesaplanir; toplama ile biriken yuvarlama hatasi olusmaz.
            var t = k * scenario.Dt_s;
            var demanded = k < steps ? scenario.Profile.At(t) : 0.0;
            var current = contactor ? demanded : 0.0;
            Voltages(groups, model, current, voltages);

            if (conditionAt is null && SoftwareProtection.Check(config.Limits, voltages.Max(), voltages.Min(), current) != ProtectionFault.None)
            {
                conditionAt = t;
            }

            var decision = controller.Step(new ControllerObservation(t, scenario.Dt_s, lastCurrent, current, voltages.Sum(), [.. voltages]));
            if (decision.ContactorClosed != contactor)
            {
                contactor = decision.ContactorClosed;
                current = contactor ? demanded : 0.0;
                Voltages(groups, model, current, voltages);
            }

            if (k % scenario.OutputEvery == 0 || k == steps)
            {
                var status = new ProtectionStatus(decision.ProtectionEnabled, contactor, decision.Fault, conditionAt, decision.TripAt_s);
                recording.Append(new TelemetryFrame(
                    SchemaInfo.Version,
                    sessionId,
                    controller.Source,
                    seq++,
                    t,
                    voltages.Sum(),
                    current,
                    groups.Average(g => g.Soc),
                    [.. voltages],
                    decision.Measured,
                    status,
                    decision.Firmware));
            }

            if (k < steps)
            {
                foreach (var g in groups)
                {
                    g.Step(current, scenario.Dt_s);
                }
            }

            lastCurrent = current;
        }

        return recording;
    }

    private static void Validate(Scenario scenario)
    {
        if (scenario.Dt_s <= 0 || scenario.OutputEvery < 1)
        {
            throw new ArgumentException("Adim pozitif ve OutputEvery >= 1 olmali.", nameof(scenario));
        }
    }

    private static void Voltages(CoulombCounter[] groups, RintGroupModel model, double current, double[] into)
    {
        for (var i = 0; i < groups.Length; i++)
        {
            into[i] = model.TerminalVoltage(groups[i].Soc, current);
        }
    }

    private static Guid DeterministicSessionId(Scenario s, BmsSettings b, DataSource source, string salt)
    {
        var key = string.Create(
            CultureInfo.InvariantCulture,
            $"{s.Name}|{s.Dt_s:R}|{s.InitialSoc:R}|{s.Seed}|{s.Profile.Duration_s:R}|{b}|{source}|{salt}");
        var bytes = System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(key));
        return new Guid(bytes.AsSpan(0, 16));
    }
}
