using System.Net;
using System.Net.Http.Json;
using Bms.Contracts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Bms.Server.IntegrationTests;

/// <summary>
/// RTOS zamanlama laboratuvari REST uclari. Gecici firmware kopyasi kullanir: depodaki
/// firmware dosyalarina asla yazmaz.
/// </summary>
public sealed class TimingEndpointTests : IClassFixture<BmsServerFactory>, IDisposable
{
    private readonly string firmwareCopy;
    private readonly WebApplicationFactory<Program> server;

    public TimingEndpointTests(BmsServerFactory factory)
    {
        firmwareCopy = Path.Combine(Path.GetTempPath(), "bms-timing-server-" + Guid.NewGuid().ToString("N"));
        CopyDirectory(Path.Combine(RepoRoot(), "firmware"), firmwareCopy);
        server = factory.WithWebHostBuilder(b => b.UseSetting(RepoPaths.FirmwareKey, firmwareCopy));
    }

    public void Dispose()
    {
        server.Dispose();
        Directory.Delete(firmwareCopy, recursive: true);
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public async Task Defaults_ReadsFirmwareTasks_AndUpdatesWhenPriorityChanges()
    {
        using var client = server.CreateClient();

        var initial = (await client.GetFromJsonAsync<TimingDefaults>("/api/timing/defaults", ContractJson.Options))!;

        Assert.False(initial.WcetMeasured);
        Assert.Contains("bms_tasks.c", initial.TaskSource, StringComparison.Ordinal);
        Assert.Equal(["protect", "measure", "soc", "can", "balance"], initial.Request.Tasks.Select(t => t.Name));
        Assert.Equal([5, 4, 3, 2, 1], initial.Request.Tasks.Select(t => t.Priority));

        // RM sirasina gecir: olcum 5, koruma 4
        var file = (await client.GetFromJsonAsync<FirmwareFileContent>("/api/firmware/file?path=core/bms_tasks.c", ContractJson.Options))!;
        var updatedText = file.Text
            .Replace("BMS_PROTECT_PERIOD_MS, 5", "BMS_PROTECT_PERIOD_MS, 4", StringComparison.Ordinal)
            .Replace("BMS_MEASURE_PERIOD_MS, 4", "BMS_MEASURE_PERIOD_MS, 5", StringComparison.Ordinal);
        var put = await client.PutAsJsonAsync("/api/firmware/file", new FirmwareFileContent("core/bms_tasks.c", updatedText), ContractJson.Options);
        Assert.Equal(HttpStatusCode.NoContent, put.StatusCode);

        var updated = (await client.GetFromJsonAsync<TimingDefaults>("/api/timing/defaults", ContractJson.Options))!;

        Assert.Contains("bms_tasks.c", updated.TaskSource, StringComparison.Ordinal);
        Assert.Equal(["measure", "protect", "soc", "can", "balance"], updated.Request.Tasks.Select(t => t.Name));
        Assert.Equal([5, 4, 3, 2, 1], updated.Request.Tasks.Select(t => t.Priority));
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public async Task Defaults_FallsBackToReportTasks_WhenFirmwareDoesNotCompile()
    {
        using var client = server.CreateClient();
        var file = (await client.GetFromJsonAsync<FirmwareFileContent>("/api/firmware/file?path=core/bms_tasks.c", ContractJson.Options))!;
        var broken = file.Text.Replace("bms_task_count =", "bms_task_count", StringComparison.Ordinal);
        await client.PutAsJsonAsync("/api/firmware/file", new FirmwareFileContent("core/bms_tasks.c", broken), ContractJson.Options);

        var fallback = (await client.GetFromJsonAsync<TimingDefaults>("/api/timing/defaults", ContractJson.Options))!;

        Assert.False(fallback.WcetMeasured);
        Assert.Contains("Ara rapor", fallback.TaskSource, StringComparison.Ordinal);
        Assert.Contains("bms_tasks.c", fallback.TaskSource, StringComparison.Ordinal);
        Assert.Equal(["protect", "measure", "soc", "can", "balance"], fallback.Request.Tasks.Select(t => t.Name));
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public async Task Analyze_ReturnsResult_AndRejectsInvalidRequestWith400()
    {
        using var client = server.CreateClient();
        var defaults = (await client.GetFromJsonAsync<TimingDefaults>("/api/timing/defaults", ContractJson.Options))!;

        var ok = await client.PostAsJsonAsync("/api/timing/analyze", defaults.Request, ContractJson.Options);
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);

        var result = (await ok.Content.ReadFromJsonAsync<TimingResult>(ContractJson.Options))!;
        Assert.Equal(5, result.Tasks.Count);
        Assert.All(result.Tasks, t => Assert.True(t.Schedulable));
        Assert.Equal(15, result.BlocksOverwritten);
        Assert.NotEmpty(result.Segments);

        var bad = defaults.Request with { Tasks = [] };
        var badResp = await client.PostAsJsonAsync("/api/timing/analyze", bad, ContractJson.Options);
        Assert.Equal(HttpStatusCode.BadRequest, badResp.StatusCode);
    }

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
