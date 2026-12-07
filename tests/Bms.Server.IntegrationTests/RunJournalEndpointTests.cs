using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Bms.Contracts;
using Microsoft.AspNetCore.SignalR.Client;

namespace Bms.Server.IntegrationTests;

public sealed class RunJournalEndpointTests : IDisposable
{
    private readonly BmsServerFactory factory = new();

    public void Dispose() => factory.Dispose();

    private async Task<List<TelemetryFrame>> StreamToEnd(string presetId)
    {
        await using var connection = factory.ConnectHub();
        await connection.StartAsync();
        var frames = new List<TelemetryFrame>();
        await foreach (var f in connection.StreamAsync<TelemetryFrame>("StreamRun", new RunRequest(presetId, 0)))
        {
            frames.Add(f);
        }

        return frames;
    }

    private static async Task<T> Get<T>(HttpClient client, string url) =>
        (await client.GetFromJsonAsync<T>(url, ContractJson.Options))!;

    [Fact]
    [Trait("Req", "UI-002")]
    public async Task FinishedRun_IsJournaledWithItsFrames()
    {
        var streamed = await StreamToEnd("sabit-1c");
        using var client = factory.CreateClient();

        var run = Assert.Single(await Get<List<RunRecord>>(client, "/api/runs"));
        Assert.Equal(RunEndReason.Completed, run.EndReason);
        Assert.Equal(DataSource.Sim, run.Source);
        Assert.Equal("sabit-1c", run.PresetId);
        Assert.Equal(streamed.Count, run.FrameCount);

        var frames = await Get<List<TelemetryFrame>>(client, $"/api/runs/{run.Id}/frames");
        Assert.Equal(streamed.Select(f => (f.Seq, f.T_s, f.PackVoltage_V, f.PackSoc)), frames.Select(f => (f.Seq, f.T_s, f.PackVoltage_V, f.PackSoc)));
    }

    [Fact]
    [Trait("Req", "UI-002")]
    public async Task RunsAndNotes_SurviveServerRestart()
    {
        await StreamToEnd("sabit-1c");
        Guid runId;
        using (var client = factory.CreateClient())
        {
            runId = Assert.Single(await Get<List<RunRecord>>(client, "/api/runs")).Id;
            var post = await client.PostAsJsonAsync($"/api/runs/{runId}/notes", new NoteRequest("1C deşarjda gerilim düşümü"), ContractJson.Options);
            Assert.Equal(HttpStatusCode.Created, post.StatusCode);
        }

        using var restarted = factory.Reopen();
        using var again = restarted.CreateClient();

        Assert.Equal(runId, Assert.Single(await Get<List<RunRecord>>(again, "/api/runs")).Id);
        var note = Assert.Single(await Get<List<RunNote>>(again, $"/api/runs/{runId}/notes"));
        Assert.Equal("1C deşarjda gerilim düşümü", note.Text);
    }

    [Fact]
    [Trait("Req", "UI-001")]
    public async Task CsvExport_ReadsBackToStreamedFrames()
    {
        var streamed = await StreamToEnd("surus-sarj");
        using var client = factory.CreateClient();
        var run = Assert.Single(await Get<List<RunRecord>>(client, "/api/runs"));

        var response = await client.GetAsync($"/api/runs/{run.Id}/export/csv");
        response.EnsureSuccessStatusCode();
        Assert.Equal("text/csv", response.Content.Headers.ContentType?.MediaType);
        Assert.StartsWith("kosu-surus-sarj-", response.Content.Headers.ContentDisposition?.FileName?.Trim('"'), StringComparison.Ordinal);

        var back = TelemetryCsv.Read(await response.Content.ReadAsStringAsync(), run.SessionId);
        Assert.Equal(streamed.Count, back.Frames.Count);
        for (var i = 0; i < streamed.Count; i++)
        {
            Assert.Equal(streamed[i].PackVoltage_V, back.Frames[i].PackVoltage_V);
            Assert.Equal(streamed[i].PackCurrent_A, back.Frames[i].PackCurrent_A);
            Assert.Equal(streamed[i].PackSoc, back.Frames[i].PackSoc);
            Assert.Equal(streamed[i].GroupVoltages_V, back.Frames[i].GroupVoltages_V);
        }
    }

    [Fact]
    [Trait("Req", "UI-001")]
    [Trait("Req", "DATA-001")]
    public async Task ParametersExport_CarriesProvenanceOfEveryValue()
    {
        await StreamToEnd("sabit-1c");
        using var client = factory.CreateClient();
        var run = Assert.Single(await Get<List<RunRecord>>(client, "/api/runs"));

        using var doc = JsonDocument.Parse(await client.GetStringAsync($"/api/runs/{run.Id}/export/parameters"));
        var root = doc.RootElement;

        Assert.Equal(SchemaInfo.Version, root.GetProperty("schemaVersion").GetString());
        var parameters = root.GetProperty("parameters").EnumerateArray().ToList();
        Assert.NotEmpty(parameters);
        Assert.All(parameters, p =>
        {
            Assert.False(string.IsNullOrEmpty(p.GetProperty("provenance").GetString()));
            Assert.False(string.IsNullOrEmpty(p.GetProperty("sourceRef").GetString()));
        });
        Assert.Equal("TrainingAssumption", root.GetProperty("ocvCurve").GetProperty("provenance").GetString());
        Assert.Equal("sabit-1c", root.GetProperty("scenario").GetProperty("id").GetString());
    }

    [Fact]
    [Trait("Req", "UI-002")]
    public async Task StoppedRun_IsJournaledAsStopped()
    {
        await using (var connection = factory.ConnectHub())
        {
            await connection.StartAsync();
            using var cts = new CancellationTokenSource();
            var count = 0;
            await Assert.ThrowsAnyAsync<OperationCanceledException>(async () =>
            {
                await foreach (var _ in connection.StreamAsync<TelemetryFrame>("StreamRun", new RunRequest("sabit-1c", 50), cts.Token))
                {
                    if (++count == 5)
                    {
                        await cts.CancelAsync();
                    }
                }
            });
        }

        using var client = factory.CreateClient();
        RunRecord? run = null;
        for (var i = 0; i < 50 && run is null; i++)
        {
            run = (await Get<List<RunRecord>>(client, "/api/runs")).SingleOrDefault();
            if (run is null)
            {
                await Task.Delay(100);
            }
        }

        Assert.NotNull(run);
        Assert.Equal(RunEndReason.Stopped, run.EndReason);
        Assert.InRange(run.FrameCount, 5, 200);
    }

    [Fact]
    public async Task Notes_RejectEmptyTextAndUnknownRun()
    {
        await StreamToEnd("sabit-1c");
        using var client = factory.CreateClient();
        var run = Assert.Single(await Get<List<RunRecord>>(client, "/api/runs"));

        var empty = await client.PostAsJsonAsync($"/api/runs/{run.Id}/notes", new NoteRequest("  "), ContractJson.Options);
        var unknown = await client.PostAsJsonAsync($"/api/runs/{Guid.NewGuid()}/notes", new NoteRequest("x"), ContractJson.Options);

        Assert.Equal(HttpStatusCode.BadRequest, empty.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }
}
