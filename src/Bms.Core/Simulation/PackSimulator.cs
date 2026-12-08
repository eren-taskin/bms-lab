using System.Globalization;
using System.Text;
using Bms.Contracts;
using Bms.Core.Control;
using Bms.Core.Estimation;
using Bms.Core.Models;
using Bms.Core.Parameters;
using Bms.Core.Protection;
using Bms.Core.Thermal;

namespace Bms.Core.Simulation;

/// <summary>
/// Sabit adimli, deterministik paket simulatoru. Her adimda: seri gruplarin Rint gerilimi,
/// 280 hucrelik termal ag (lab varsayimi), kontrolcunun karari (C# referans ya da kullanicinin
/// firmware'i; yalniz fiziksel NTC olcumlerini gorur), kontaktor durumuna gore akim.
/// Esigin gercekte asildigi an kontrolcuden bagimsiz izlenir; algilama gecikmesi buradan cikar.
/// </summary>
public sealed class PackSimulator(PackDefinition pack, OcvCurve ocv)
{
    /// <summary>C# referans kontrolcuyle (SIM) kosar.</summary>
    public TelemetryRecording Run(
        Scenario scenario,
        BmsSettings? settings = null,
        IReadOnlyList<NtcPlacement>? ntcPlacements = null)
    {
        Validate(scenario);
        var config = BmsConfiguration.Create(pack, settings);
        using var controller = new ReferenceController(config, scenario.Dt_s);
        return Run(scenario, config, controller, string.Empty, ntcPlacements);
    }

    /// <summary>Verilen kontrolcuyle kosar. sessionSalt oturum kimligini ayirt eder (ayar, firmware ozeti).</summary>
    public TelemetryRecording Run(
        Scenario scenario,
        BmsConfiguration config,
        IBmsController controller,
        string sessionSalt,
        IReadOnlyList<NtcPlacement>? ntcPlacements = null)
    {
        Validate(scenario);
        var model = new RintGroupModel(ocv, config.Pack.Parameters.Value(ParameterNames.CellR0_Ohm), config.Pack.Parallel);
        var groups = Enumerable.Range(0, config.Pack.Series)
            .Select(_ => new CoulombCounter(config.Pack.GroupCapacity_Ah, scenario.InitialSoc))
            .ToArray();

        var topology = PackTopology.ForPack(config.Pack);
        var placements = ntcPlacements ?? topology.DefaultNtcPlacements();
        var thermal = new PackThermalModel(config.Pack, topology, placements, scenario.Thermal);

        var sessionId = DeterministicSessionId(scenario, config.Settings, controller.Source, sessionSalt, placements);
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

            // Esik gercekte (en sicak/en soguk gercek hucre dahil) ilk ne zaman asildi?
            if (conditionAt is null &&
                SoftwareProtection.Check(
                    config.Limits,
                    voltages.Max(),
                    voltages.Min(),
                    current,
                    thermal.TrueMax_C,
                    thermal.TrueMin_C) != ProtectionFault.None)
            {
                conditionAt = t;
            }

            // Kontrolcuye yalniz fiziksel NTC olcumleri gider; gercek 280 hucre sicakligi gitmez.
            var decision = controller.Step(new ControllerObservation(
                t,
                scenario.Dt_s,
                lastCurrent,
                current,
                voltages.Sum(),
                [.. voltages],
                [.. thermal.CurrentNtcTemperatures_C]));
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
                    decision.Firmware,
                    thermal.Snapshot()));
            }

            if (k < steps)
            {
                foreach (var g in groups)
                {
                    g.Step(current, scenario.Dt_s);
                }

                thermal.Step(current, scenario.Dt_s);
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

    private static Guid DeterministicSessionId(
        Scenario s,
        BmsSettings b,
        DataSource source,
        string salt,
        IReadOnlyList<NtcPlacement> placements)
    {
        var ntcKey = new StringBuilder();
        foreach (var ntc in placements)
        {
            ntcKey.Append(CultureInfo.InvariantCulture, $"{ntc.Id}:{ntc.ModuleIndex},{ntc.LocalRow},{ntc.ParallelCol};");
        }

        var key = string.Create(
            CultureInfo.InvariantCulture,
            $"{s.Name}|{s.Dt_s:R}|{s.InitialSoc:R}|{s.Seed}|{s.Profile.Duration_s:R}|{b}|{source}|{salt}|{ntcKey}");
        var bytes = System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(key));
        return new Guid(bytes.AsSpan(0, 16));
    }
}
