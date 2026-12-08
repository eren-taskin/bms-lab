using Bms.Contracts;
using Bms.Sil;

namespace Bms.Server;

/// <summary>Kod paneli uclari: dosyalar, derleme, son SIL kosusunun konsolu, dersler.</summary>
public static class FirmwareEndpoints
{
    public static void MapFirmwareEndpoints(this IEndpointRouteBuilder app)
    {
        var fw = app.MapGroup("/api/firmware");

        fw.MapGet("/files", (FirmwareWorkspace w) => w.List());

        fw.MapGet("/file", (string path, FirmwareWorkspace w) => Guard(() => Results.Ok(w.Read(path))));

        fw.MapPut("/file", (FirmwareFileContent body, FirmwareWorkspace w) => Guard(() =>
        {
            w.Write(body.Path, body.Text ?? string.Empty);
            return Results.NoContent();
        }));

        fw.MapPost("/build", (FirmwareBuilder b) => b.Build().Result);

        fw.MapGet("/last-run", (FirmwareRunLogStore s) => s.Last);

        app.MapGet("/api/sil/defaults", () => SilDefaults.Options);

        app.MapGet("/api/lessons", (LessonLibrary l) => l.List());
        app.MapGet("/api/lessons/{id}", (string id, LessonLibrary l) =>
            l.Get(id) is { } lesson ? Results.Ok(lesson) : Results.NotFound());
    }

    private static IResult Guard(Func<IResult> action)
    {
        try
        {
            return action();
        }
        catch (UnauthorizedAccessException ex)
        {
            return Results.Problem(ex.Message, statusCode: StatusCodes.Status403Forbidden);
        }
        catch (FileNotFoundException ex)
        {
            return Results.Problem(ex.Message, statusCode: StatusCodes.Status404NotFound);
        }
        catch (ArgumentException ex)
        {
            return Results.Problem(ex.Message, statusCode: StatusCodes.Status400BadRequest);
        }
    }
}
