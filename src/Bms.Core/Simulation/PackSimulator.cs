using Bms.Contracts;
using Bms.Core.Estimation;
using Bms.Core.Models;
using Bms.Core.Parameters;

namespace Bms.Core.Simulation;

/// <summary>
/// Sabit adimli, deterministik paket simulatoru (Faz 1a): 35 seri grup, her grup Rint
/// modeli ve kendi Coulomb sayaci. Dengeleme, sicaklik ve olcum zinciri yoktur.
/// Paket SOC'si gruplarin ortalamasidir.
/// </summary>
public sealed class PackSimulator(PackDefinition pack, OcvCurve ocv)
{
    public TelemetryRecording Run(Scenario scenario)
    {
        if (scenario.Dt_s <= 0 || scenario.OutputEvery < 1)
        {
            throw new ArgumentException("Adim pozitif ve OutputEvery >= 1 olmali.", nameof(scenario));
        }

        var model = new RintGroupModel(ocv, pack.Parameters.Value(ParameterNames.CellR0_Ohm), pack.Parallel);
        var groups = Enumerable.Range(0, pack.Series)
            .Select(_ => new CoulombCounter(pack.GroupCapacity_Ah, scenario.InitialSoc))
            .ToArray();

        var sessionId = DeterministicSessionId(scenario);
        var recording = new TelemetryRecording(sessionId, DataSource.Sim);
        var steps = (long)Math.Round(scenario.Profile.Duration_s / scenario.Dt_s);
        long seq = 0;

        for (long k = 0; k <= steps; k++)
        {
            // t = k*dt carpimla hesaplanir; toplama ile biriken yuvarlama hatasi olusmaz.
            var t = k * scenario.Dt_s;
            var current = k < steps ? scenario.Profile.At(t) : 0.0;

            if (k % scenario.OutputEvery == 0 || k == steps)
            {
                recording.Append(Frame(sessionId, seq++, t, current, groups, model));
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

    private static TelemetryFrame Frame(Guid sessionId, long seq, double t, double current, CoulombCounter[] groups, RintGroupModel model)
    {
        var voltages = new double[groups.Length];
        var socSum = 0.0;
        for (var i = 0; i < groups.Length; i++)
        {
            voltages[i] = model.TerminalVoltage(groups[i].Soc, current);
            socSum += groups[i].Soc;
        }

        return new TelemetryFrame(
            SchemaInfo.Version,
            sessionId,
            DataSource.Sim,
            seq,
            t,
            voltages.Sum(),
            current,
            socSum / groups.Length,
            voltages);
    }

    /// <summary>Oturum kimligi senaryodan turetilir; boylece ciktilar bayt bayt tekrarlanabilir.</summary>
    private static Guid DeterministicSessionId(Scenario s)
    {
        var bytes = System.Security.Cryptography.SHA256.HashData(
            System.Text.Encoding.UTF8.GetBytes($"{s.Name}|{s.Dt_s:R}|{s.InitialSoc:R}|{s.Seed}|{s.Profile.Duration_s:R}"));
        return new Guid(bytes.AsSpan(0, 16));
    }
}
