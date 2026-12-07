using System.Diagnostics;
using System.Runtime.CompilerServices;
using Bms.Contracts;
using Bms.Core.Parameters;
using Bms.Core.Simulation;
using Bms.Storage;
using Microsoft.AspNetCore.SignalR;

namespace Bms.Server;

/// <summary>
/// Canli simulasyon akisi. Cekirdek kosuyu deterministik olarak hesaplar; hub cerceveleri
/// istenen hizda (duvar saatine gore) istemciye akitir. Kosu bitince ya da durdurulunca
/// gonderilen cerceveler deney gunlugune yazilir.
/// </summary>
public sealed class SimulationHub(RunJournal journal, TimeProvider time, ILogger<SimulationHub> logger) : Hub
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

        var pack = PackDefinition.Default();
        var ocv = TrainingAssumptions.LinearOcv;
        var recording = new PackSimulator(pack, ocv).Run(preset.Scenario);
        var sent = new TelemetryRecording(recording.SessionId, recording.Source);
        var startedAt = time.GetUtcNow();
        var clock = Stopwatch.StartNew();

        try
        {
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
                sent.Append(frame);
                yield return frame;
            }
        }
        finally
        {
            Save(preset, request, startedAt, sent, recording.Frames.Count, RunConfiguration.ToJson(pack, ocv, preset));
        }
    }

    private void Save(ScenarioPreset preset, RunRequest request, DateTimeOffset startedAt, TelemetryRecording sent, int total, string parametersJson)
    {
        if (sent.Frames.Count == 0)
        {
            return;
        }

        var run = new RunRecord(
            Guid.NewGuid(),
            sent.SessionId,
            sent.Source,
            preset.Id,
            preset.Name,
            startedAt,
            request.Speed,
            sent.Frames.Count,
            sent.Frames[^1].T_s,
            sent.Frames.Count == total ? RunEndReason.Completed : RunEndReason.Stopped);
        try
        {
            journal.SaveRun(run, sent, parametersJson);
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Kosu gunluge yazilamadi ({Preset})", preset.Id);
        }
    }
}
