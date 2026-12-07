using System.Diagnostics;
using System.Runtime.CompilerServices;
using Bms.Contracts;
using Bms.Core.Parameters;
using Bms.Core.Simulation;
using Microsoft.AspNetCore.SignalR;

namespace Bms.Server;

/// <summary>
/// Canli simulasyon akisi. Cekirdek kosuyu deterministik olarak hesaplar; hub cerceveleri
/// istenen hizda (duvar saatine gore) istemciye akitir.
/// </summary>
public sealed class SimulationHub : Hub
{
    public const string Path = "/hubs/simulation";
    public const double MaxSpeed = 1000;

    public async IAsyncEnumerable<TelemetryFrame> StreamRun(
        RunRequest request,
        [EnumeratorCancellation] CancellationToken cancellationToken)
    {
        var preset = ScenarioLibrary.Find(request.PresetId)
            ?? throw new HubException($"Bilinmeyen senaryo: {request.PresetId}");

        if (!double.IsFinite(request.Speed) || request.Speed < 0 || request.Speed > MaxSpeed)
        {
            throw new HubException($"Hiz 0 ile {MaxSpeed} arasinda olmali.");
        }

        var simulator = new PackSimulator(PackDefinition.Default(), TrainingAssumptions.LinearOcv);
        var recording = simulator.Run(preset.Scenario);
        var clock = Stopwatch.StartNew();

        foreach (var frame in recording.Frames)
        {
            if (request.Speed > 0)
            {
                var due = TimeSpan.FromSeconds(frame.T_s / request.Speed);
                var wait = due - clock.Elapsed;
                if (wait > TimeSpan.Zero)
                {
                    await Task.Delay(wait, cancellationToken);
                }
            }

            cancellationToken.ThrowIfCancellationRequested();
            yield return frame;
        }
    }
}
