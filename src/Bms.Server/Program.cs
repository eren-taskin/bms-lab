using Bms.Contracts;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/api/health", () => new HealthResponse("ok", SchemaInfo.Version));

app.Run();

public sealed record HealthResponse(string Status, string SchemaVersion);

/// <summary>Entegrasyon testlerinde WebApplicationFactory icin gorunur giris noktasi.</summary>
public partial class Program;
