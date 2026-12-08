using Bms.Contracts;
using Bms.Core.Simulation;
using Bms.Server;
using Bms.Sil;
using Bms.Storage;

var builder = WebApplication.CreateBuilder(args);
builder.Services.ConfigureHttpJsonOptions(o => ContractJson.Configure(o.SerializerOptions));
builder.Services.AddSignalR().AddJsonProtocol(o => ContractJson.Configure(o.PayloadSerializerOptions));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton(sp => new RunJournal(StoragePaths.Resolve(sp.GetRequiredService<IConfiguration>())));
builder.Services.AddSingleton(sp => new FirmwareWorkspace(
    RepoPaths.Firmware(sp.GetRequiredService<IConfiguration>(), sp.GetRequiredService<IHostEnvironment>())));
builder.Services.AddSingleton<FirmwareBuilder>();
builder.Services.AddSingleton<FirmwareRunLogStore>();
builder.Services.AddSingleton(sp => new LessonLibrary(
    RepoPaths.Content(sp.GetRequiredService<IConfiguration>(), sp.GetRequiredService<IHostEnvironment>())));

var app = builder.Build();

app.MapGet("/api/health", () => new HealthResponse("ok", SchemaInfo.Version));

app.MapGet("/api/scenarios", () => ScenarioLibrary.Presets.Select(p => new ScenarioSummary(
    p.Id,
    p.Name,
    p.Description,
    p.Scenario.Profile.Duration_s,
    p.Scenario.Dt_s,
    p.Scenario.Dt_s * p.Scenario.OutputEvery)));

app.MapGet("/api/bms/defaults", () => BmsConfiguration.DefaultSettings(Bms.Core.Parameters.PackDefinition.Default()));

app.MapPost("/api/bms/measurement-chain", (BmsSettings settings) =>
{
    try
    {
        return Results.Ok(BmsConfiguration.Create(Bms.Core.Parameters.PackDefinition.Default(), settings).Chain.Summary());
    }
    catch (InvalidParameterException ex)
    {
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["settings"] = [ex.Message] });
    }
});

app.MapRunEndpoints();
app.MapFirmwareEndpoints();
app.MapTimingEndpoints();
app.MapPackEndpoints();
app.MapHub<SimulationHub>(SimulationHub.Path);

app.Run();

public sealed record HealthResponse(string Status, string SchemaVersion);

/// <summary>Entegrasyon testlerinde WebApplicationFactory icin gorunur giris noktasi.</summary>
public partial class Program;
