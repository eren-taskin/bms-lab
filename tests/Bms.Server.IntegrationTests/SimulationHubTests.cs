using System.Net.Http.Json;
using Bms.Contracts;
using Bms.Core.Simulation;
using Bms.Server;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.AspNetCore.SignalR;

namespace Bms.Server.IntegrationTests;

public class SimulationHubTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private HubConnection Connect()
    {
        var server = factory.Server;
        return new HubConnectionBuilder()
            .WithUrl(new Uri(server.BaseAddress, SimulationHub.Path.TrimStart('/')), o =>
            {
                o.Transports = HttpTransportType.LongPolling;
                o.HttpMessageHandlerFactory = _ => server.CreateHandler();
            })
            .AddJsonProtocol(o => ContractJson.Configure(o.PayloadSerializerOptions))
            .Build();
    }

    [Fact]
    [Trait("Req", "UI-003")]
    public async Task StreamRun_DeliversEveryFrameInOrder()
    {
        await using var connection = Connect();
        await connection.StartAsync();

        var frames = new List<TelemetryFrame>();
        await foreach (var f in connection.StreamAsync<TelemetryFrame>("StreamRun", new RunRequest("surus-sarj", 0)))
        {
            frames.Add(f);
        }

        var preset = ScenarioLibrary.Find("surus-sarj")!;
        var expectedCount = (int)(preset.Scenario.Profile.Duration_s / preset.Scenario.Dt_s / preset.Scenario.OutputEvery) + 1;

        Assert.Equal(expectedCount, frames.Count);
        Assert.Equal(Enumerable.Range(0, frames.Count).Select(i => (long)i), frames.Select(f => f.Seq));
        Assert.All(frames, f =>
        {
            Assert.Equal(DataSource.Sim, f.Source);
            Assert.Equal(SchemaInfo.Version, f.SchemaVersion);
            Assert.Equal(35, f.GroupVoltages_V.Count);
        });
    }

    [Fact]
    [Trait("Req", "UI-003")]
    public async Task StreamRun_StreamedFramesEqualCoreOutput()
    {
        await using var connection = Connect();
        await connection.StartAsync();

        var streamed = new List<TelemetryFrame>();
        await foreach (var f in connection.StreamAsync<TelemetryFrame>("StreamRun", new RunRequest("sabit-1c", 0)))
        {
            streamed.Add(f);
        }

        var direct = new PackSimulator(
                Bms.Core.Parameters.PackDefinition.Default(),
                Bms.Core.Parameters.TrainingAssumptions.LinearOcv)
            .Run(ScenarioLibrary.Find("sabit-1c")!.Scenario);

        Assert.Equal(direct.Frames.Count, streamed.Count);
        Assert.Equal(direct.Frames[^1].PackSoc, streamed[^1].PackSoc);
        Assert.Equal(direct.Frames[^1].PackVoltage_V, streamed[^1].PackVoltage_V);
    }

    [Fact]
    [Trait("Req", "UI-003")]
    public async Task StreamRun_RejectsUnknownPresetAndBadSpeed()
    {
        await using var connection = Connect();
        await connection.StartAsync();

        await Assert.ThrowsAsync<HubException>(async () =>
        {
            await foreach (var _ in connection.StreamAsync<TelemetryFrame>("StreamRun", new RunRequest("yok", 0)))
            {
            }
        });

        await Assert.ThrowsAsync<HubException>(async () =>
        {
            await foreach (var _ in connection.StreamAsync<TelemetryFrame>("StreamRun", new RunRequest("sabit-1c", -1)))
            {
            }
        });
    }

    [Fact]
    [Trait("Req", "UI-003")]
    public async Task Scenarios_ListsPresets()
    {
        using var client = factory.CreateClient();

        var list = await client.GetFromJsonAsync<List<ScenarioSummary>>("/api/scenarios", ContractJson.Options);

        Assert.NotNull(list);
        Assert.Contains(list, s => s.Id == "surus-sarj" && s.Duration_s == 60);
    }
}
