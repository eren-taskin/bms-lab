using System.Diagnostics;
using System.Runtime.CompilerServices;
using Bms.Contracts;
using Bms.Core.Parameters;
using Bms.Core.Simulation;
using Bms.Core.Control;
using Bms.Sil;
using Bms.Storage;
using Microsoft.AspNetCore.SignalR;

namespace Bms.Server;

/// <summary>
/// Canli simulasyon akisi. Cekirdek kosuyu deterministik olarak hesaplar; hub cerceveleri
/// istenen hizda (duvar saatine gore) istemciye akitir. Kosu bitince ya da durdurulunca
/// gonderilen cerceveler deney gunlugune yazilir.
/// </summary>
public sealed class SimulationHub(
    RunJournal journal,
    TimeProvider time,
    FirmwareBuilder builder,
    FirmwareRunLogStore runLog,
    ILogger<SimulationHub> logger) : Hub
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
        BmsConfiguration config;
        TelemetryRecording recording;
        object controllerInfo;
        try
        {
            config = BmsConfiguration.Create(pack, request.Settings);
            if (request.Controller == ControllerKind.Firmware)
            {
                (recording, controllerInfo) = RunFirmware(preset, config, request.Sil ?? SilDefaults.Options, request.NtcPlacements);
            }
            else
            {
                recording = new PackSimulator(pack, ocv).Run(preset.Scenario, request.Settings, request.NtcPlacements);
                controllerInfo = new { Kind = ControllerKind.Reference, NtcPlacements = request.NtcPlacements };
            }
        }
        catch (InvalidParameterException ex)
        {
            throw new HubException($"Gecersiz ayar: {ex.Message}");
        }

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
            Save(preset, request, startedAt, sent, recording.Frames.Count, RunConfiguration.ToJson(config, ocv, preset, controllerInfo));
        }
    }

    private (TelemetryRecording Recording, object Info) RunFirmware(
        ScenarioPreset preset,
        BmsConfiguration config,
        SilOptions options,
        IReadOnlyList<NtcPlacement>? ntcPlacements)
    {
        try
        {
            SilDefaults.Validate(options);
        }
        catch (ArgumentException ex)
        {
            throw new HubException($"Gecersiz SIL ayari: {ex.Message}");
        }

        var build = builder.Build();
        if (!build.Result.Ok || build.ExecutablePath is null)
        {
            var first = build.Result.Diagnostics.FirstOrDefault(d => d.Severity == "error");
            throw new HubException(first is null
                ? $"Firmware derlenemedi. {build.Result.Output}"
                : $"Firmware derlenemedi: {first.File}:{first.Line}: {first.Message}");
        }

        using var controller = new FirmwareController(build.ExecutablePath, preset.Scenario.InitialSoc, options, config.Chain);
        try
        {
            var recording = new PackSimulator(config.Pack, TrainingAssumptions.LinearOcv)
                .Run(preset.Scenario, config, controller, $"{build.SourceHash}|{options}", ntcPlacements);
            runLog.Last = new FirmwareRunLog(controller.Console, controller.Tasks, null);
            return (recording, new { Kind = ControllerKind.Firmware, FirmwareSourceHash = build.SourceHash, Sil = options, NtcPlacements = ntcPlacements });
        }
        catch (FirmwareRuntimeException ex)
        {
            runLog.Last = new FirmwareRunLog(controller.Console, controller.Tasks, ex.Message);
            throw new HubException(ex.Message);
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
