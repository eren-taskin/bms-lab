using Bms.Contracts;
using Bms.Core.Measurement;
using Bms.Core.Parameters;

namespace Bms.Sil;

/// <summary>Firmware'in bms_tasks[] tablosunu okuma sonucu.</summary>
public sealed record FirmwareTaskReadResult(IReadOnlyList<FirmwareTask>? Tasks, string? Error);

/// <summary>
/// Firmware'i derler, SIL surecini baslatip bms_tasks[] tablosunu okur ve kapatir.
/// Zamanlama laboratuvari periyot ve oncelikleri kullanicinin kendi C kodundan boyle alir.
/// </summary>
public static class FirmwareTaskReader
{
    public static FirmwareTaskReadResult Read(FirmwareBuilder builder)
    {
        var build = builder.Build();
        if (!build.Result.Ok || build.ExecutablePath is null)
        {
            var first = build.Result.Diagnostics.FirstOrDefault(d => d.Severity == "error");
            var reason = first is null
                ? (string.IsNullOrWhiteSpace(build.Result.Output) ? "derleme basarisiz" : build.Result.Output)
                : $"{first.File}:{first.Line}: {first.Message}";
            return new FirmwareTaskReadResult(null, $"derlenemedi ({reason})");
        }

        try
        {
            var chain = new MeasurementChain(PackDefinition.Default());
            using var controller = new FirmwareController(build.ExecutablePath, 0.5, SilDefaults.Options, chain);
            if (controller.Tasks.Count == 0)
            {
                return new FirmwareTaskReadResult(null, "gorev tablosu bos");
            }

            return new FirmwareTaskReadResult(controller.Tasks.ToList(), null);
        }
        catch (FirmwareRuntimeException ex)
        {
            return new FirmwareTaskReadResult(null, ex.Message);
        }
    }
}
