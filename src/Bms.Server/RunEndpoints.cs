using System.Globalization;
using System.Text;
using Bms.Contracts;
using Bms.Storage;

namespace Bms.Server;

/// <summary>Deney gunlugu REST uclari: liste, cerceveler, notlar ve disa aktarma.</summary>
public static class RunEndpoints
{
    public static void MapRunEndpoints(this IEndpointRouteBuilder app)
    {
        var runs = app.MapGroup("/api/runs");

        runs.MapGet("/", (RunJournal j) => j.ListRuns());

        runs.MapGet("/{id:guid}", (Guid id, RunJournal j) =>
            j.GetRun(id) is { } run ? Results.Ok(run) : Results.NotFound());

        runs.MapGet("/{id:guid}/frames", (Guid id, RunJournal j) =>
            j.GetRecording(id) is { } rec ? Results.Ok(rec.Frames) : Results.NotFound());

        runs.MapGet("/{id:guid}/export/csv", (Guid id, RunJournal j) =>
        {
            var run = j.GetRun(id);
            var rec = j.GetRecording(id);
            return run is null || rec is null
                ? Results.NotFound()
                : Results.File(Encoding.UTF8.GetBytes(TelemetryCsv.Write(rec)), "text/csv", FileName(run, "csv"));
        });

        runs.MapGet("/{id:guid}/export/parameters", (Guid id, RunJournal j) =>
        {
            var run = j.GetRun(id);
            var json = j.GetParametersJson(id);
            return run is null || json is null
                ? Results.NotFound()
                : Results.File(Encoding.UTF8.GetBytes(json), "application/json", FileName(run, "parametreler.json"));
        });

        runs.MapGet("/{id:guid}/notes", (Guid id, RunJournal j) =>
            j.GetRun(id) is null ? Results.NotFound() : Results.Ok(j.ListNotes(id)));

        runs.MapPost("/{id:guid}/notes", (Guid id, NoteRequest body, RunJournal j, TimeProvider time) =>
        {
            if (j.GetRun(id) is null)
            {
                return Results.NotFound();
            }

            try
            {
                var note = j.AddNote(id, body.Text ?? string.Empty, time.GetUtcNow());
                return Results.Created($"/api/runs/{id}/notes/{note.Id}", note);
            }
            catch (ArgumentException ex)
            {
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["text"] = [ex.Message] });
            }
        });
    }

    /// <summary>Ornek: kosu-surus-sarj-20261207-221500.csv (UTC).</summary>
    public static string FileName(RunRecord run, string extension) =>
        string.Create(CultureInfo.InvariantCulture, $"kosu-{run.PresetId}-{run.StartedAt.UtcDateTime:yyyyMMdd-HHmmss}.{extension}");
}
