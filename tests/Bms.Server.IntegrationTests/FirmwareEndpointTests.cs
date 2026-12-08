using System.Net;
using System.Net.Http.Json;
using Bms.Contracts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;

namespace Bms.Server.IntegrationTests;

/// <summary>
/// Kod paneli ve ders uclari. Sunucu firmware klasorunun gecici bir kopyasini kullanir:
/// testler depodaki firmware dosyalarina asla yazmaz.
/// </summary>
public sealed class FirmwareEndpointTests : IClassFixture<BmsServerFactory>, IDisposable
{
    private readonly string firmwareCopy;
    private readonly WebApplicationFactory<Program> server;

    public FirmwareEndpointTests(BmsServerFactory factory)
    {
        firmwareCopy = Path.Combine(Path.GetTempPath(), "bms-fw-server-" + Guid.NewGuid().ToString("N"));
        CopyDirectory(Path.Combine(RepoRoot(), "firmware"), firmwareCopy);
        server = factory.WithWebHostBuilder(b => b.UseSetting(RepoPaths.FirmwareKey, firmwareCopy));
    }

    public void Dispose()
    {
        server.Dispose();
        Directory.Delete(firmwareCopy, recursive: true);
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public async Task Files_ListsCoreSilTarget_WithWritePermissions()
    {
        using var client = server.CreateClient();

        var files = (await client.GetFromJsonAsync<List<FirmwareFile>>("/api/firmware/files", ContractJson.Options))!
            .ToDictionary(f => f.Path);

        Assert.False(files["core/bms_adc.c"].ReadOnly);
        Assert.False(files["target/bms_freertos.c"].ReadOnly);
        Assert.False(files["target/bms_target.c"].ReadOnly);
        Assert.True(files["core/bms_params.h"].ReadOnly);
        Assert.True(files["sil/sil_main.c"].ReadOnly);
        Assert.Contains("SIL'de derlenmez", files["target/bms_target.c"].Role, StringComparison.Ordinal);
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public async Task Write_GoesToCoreOnly()
    {
        using var client = server.CreateClient();
        var original = (await client.GetFromJsonAsync<FirmwareFileContent>("/api/firmware/file?path=core/bms_app.c", ContractJson.Options))!;

        var ok = await Put(client, "core/bms_app.c", original.Text + "\n/* not */\n");
        var sil = await Put(client, "sil/sil_main.c", "int main(void) { return 0; }\n");
        var generated = await Put(client, "core/bms_params.h", "#define X 1\n");
        var outside = await Put(client, "core/../../evil.c", "x");
        var missing = await client.GetAsync("/api/firmware/file?path=core/yok.c");

        Assert.Equal(HttpStatusCode.NoContent, ok.StatusCode);
        Assert.EndsWith("/* not */\n", File.ReadAllText(Path.Combine(firmwareCopy, "core", "bms_app.c")), StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.Forbidden, sil.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, generated.StatusCode);
        Assert.Contains(outside.StatusCode, new[] { HttpStatusCode.BadRequest, HttpStatusCode.Forbidden });
        Assert.False(File.Exists(Path.Combine(Path.GetDirectoryName(firmwareCopy)!, "evil.c")));
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);
    }

    [Fact]
    [Trait("Req", "EMB-007")]
    public async Task Lessons_LinkOnlyToExistingFirmwareFiles()
    {
        using var client = server.CreateClient();

        var lessons = (await client.GetFromJsonAsync<List<LessonSummary>>("/api/lessons", ContractJson.Options))!;
        var files = (await client.GetFromJsonAsync<List<FirmwareFile>>("/api/firmware/files", ContractJson.Options))!
            .Select(f => f.Path)
            .ToHashSet();
        var adc = (await client.GetFromJsonAsync<Lesson>("/api/lessons/01-adc-timer-dma", ContractJson.Options))!;
        var traversal = await client.GetAsync("/api/lessons/..%2Fsecret");

        Assert.True(lessons.Count >= 5);
        Assert.All(lessons, l =>
        {
            Assert.NotEmpty(l.Files);
            Assert.DoesNotContain(l.Files, f => !files.Contains(f));
            Assert.NotEqual(l.Id, l.Title);
        });
        Assert.Contains("2727", adc.Markdown, StringComparison.Ordinal);
        Assert.Contains("core/bms_adc.c", adc.Files);
        Assert.Equal(HttpStatusCode.NotFound, traversal.StatusCode);
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public async Task StreamRun_WithFirmwareController_TripsInClosedLoop()
    {
        await using var connection = ConnectHub();
        await connection.StartAsync();
        using var client = server.CreateClient();

        var frames = new List<TelemetryFrame>();
        await foreach (var f in connection.StreamAsync<TelemetryFrame>(
            "StreamRun", new RunRequest("sarj-ov", 0, Controller: ControllerKind.Firmware)))
        {
            frames.Add(f);
        }

        var log = (await client.GetFromJsonAsync<FirmwareRunLog>("/api/firmware/last-run", ContractJson.Options))!;

        Assert.All(frames, f => Assert.Equal(DataSource.Sil, f.Source));
        Assert.Equal(ProtectionFault.CellOv, frames[^1].Protection!.Fault);
        Assert.False(frames[^1].Protection!.ContactorClosed);
        Assert.Equal(FirmwareState.Fault, frames[^1].Firmware!.State);
        Assert.Equal(["protect", "measure", "soc", "can", "balance"], log.Tasks.Select(t => t.Name));
        Assert.Null(log.Error);
    }

    private HubConnection ConnectHub() =>
        new HubConnectionBuilder()
            .WithUrl(new Uri(server.Server.BaseAddress, SimulationHub.Path.TrimStart('/')), o =>
            {
                o.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;
                o.HttpMessageHandlerFactory = _ => server.Server.CreateHandler();
            })
            .AddJsonProtocol(o => ContractJson.Configure(o.PayloadSerializerOptions))
            .Build();

    private static Task<HttpResponseMessage> Put(HttpClient client, string path, string text) =>
        client.PutAsJsonAsync("/api/firmware/file", new FirmwareFileContent(path, text), ContractJson.Options);

    private static string RepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "BmsLab.sln")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new DirectoryNotFoundException("BmsLab.sln");
    }

    private static void CopyDirectory(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var f in Directory.EnumerateFiles(from))
        {
            File.Copy(f, Path.Combine(to, Path.GetFileName(f)));
        }

        foreach (var d in Directory.EnumerateDirectories(from))
        {
            CopyDirectory(d, Path.Combine(to, Path.GetFileName(d)));
        }
    }
}
