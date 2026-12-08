using Bms.Contracts;
using Bms.Core.Timing;
using Bms.Sil;

namespace Bms.Server;

/// <summary>RTOS zamanlama laboratuvari uclari: varsayilan gorev kumesi ve RTA + simulasyon analizi.</summary>
public static class TimingEndpoints
{
    public static void MapTimingEndpoints(this IEndpointRouteBuilder app)
    {
        var timing = app.MapGroup("/api/timing");

        timing.MapGet("/defaults", (FirmwareBuilder builder) =>
        {
            var read = FirmwareTaskReader.Read(builder);
            if (read.Tasks is { Count: > 0 } tasks)
            {
                try
                {
                    var req = TimingExamples.Request(tasks);
                    TimingLab.Validate(req);
                    return new TimingDefaults(req, "firmware/core/bms_tasks.c", WcetMeasured: false, TimingExamples.Note);
                }
                catch (ArgumentException ex)
                {
                    return new TimingDefaults(
                        TimingExamples.Request(TimingExamples.ReportTasks()),
                        $"Ara rapor (firmware gorev tablosu gecersiz: {ex.Message})",
                        WcetMeasured: false,
                        TimingExamples.Note);
                }
            }

            return new TimingDefaults(
                TimingExamples.Request(TimingExamples.ReportTasks()),
                $"Ara rapor (firmware okunamadi: {read.Error})",
                WcetMeasured: false,
                TimingExamples.Note);
        });

        timing.MapPost("/analyze", (TimingRequest request) =>
        {
            try
            {
                return Results.Ok(TimingLab.Run(request));
            }
            catch (ArgumentException ex)
            {
                return Results.Problem(ex.Message, statusCode: StatusCodes.Status400BadRequest);
            }
        });
    }
}
