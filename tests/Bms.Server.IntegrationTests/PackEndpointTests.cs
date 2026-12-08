using System.Net.Http.Json;
using Bms.Contracts;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;

namespace Bms.Server.IntegrationTests;

/// <summary>Fiziksel paket yerlesimi (GET /api/pack/layout) ve NTC yerlesimli SignalR kosu testleri.</summary>
public class PackEndpointTests(BmsServerFactory server) : IClassFixture<BmsServerFactory>
{
    [Fact]
    [Trait("Req", "PHY-001")]
    [Trait("Req", "SIM-008")]
    public async Task GetPackLayout_Returns280Cells_AndTable2Limits()
    {
        using var client = server.CreateClient();

        var layout = await client.GetFromJsonAsync<PackLayout>("/api/pack/layout", ContractJson.Options);

        Assert.NotNull(layout);
        Assert.Equal(280, layout.TotalCells);
        Assert.Equal(35, layout.SeriesCount);
        Assert.Equal(8, layout.ParallelCount);
        Assert.Equal([8, 8, 8, 8, 3], layout.Modules.Select(m => m.SeriesCount));
        Assert.All(layout.Modules, m => Assert.False(m.SlaveAfeFinalized));
        Assert.Equal(0.0, layout.ChargeTempMin_C);
        Assert.Equal(45.0, layout.ChargeTempMax_C);
        Assert.Equal(60.0, layout.DischargeTempMax_C);
        Assert.Equal(10, layout.DefaultNtcPlacements.Count);
        Assert.Equal(10, layout.EdgeOnlyNtcPlacements.Count);
        Assert.Contains("Lab varsayimi", layout.ThermalAssumptions.SourceNote, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    [Trait("Req", "PHY-002")]
    [Trait("Req", "SIM-008")]
    public async Task StreamRun_AcceptsCustomNtcPlacements_AndStreams280CellThermalMap()
    {
        using var client = server.CreateClient();
        var layout = (await client.GetFromJsonAsync<PackLayout>("/api/pack/layout", ContractJson.Options))!;

        await using var connection = new HubConnectionBuilder()
            .WithUrl(new Uri(server.Server.BaseAddress, SimulationHub.Path.TrimStart('/')), o =>
            {
                o.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;
                o.HttpMessageHandlerFactory = _ => server.Server.CreateHandler();
            })
            .AddJsonProtocol(o => ContractJson.Configure(o.PayloadSerializerOptions))
            .Build();
        await connection.StartAsync();

        var goodFrames = new List<TelemetryFrame>();
        await foreach (var f in connection.StreamAsync<TelemetryFrame>(
            "StreamRun", new RunRequest("desarj-ot", 0, NtcPlacements: layout.DefaultNtcPlacements)))
        {
            goodFrames.Add(f);
        }

        var edgeFrames = new List<TelemetryFrame>();
        await foreach (var f in connection.StreamAsync<TelemetryFrame>(
            "StreamRun", new RunRequest("desarj-ot", 0, NtcPlacements: layout.EdgeOnlyNtcPlacements)))
        {
            edgeFrames.Add(f);
        }

        Assert.All(goodFrames, f =>
        {
            Assert.NotNull(f.Thermal);
            Assert.Equal(280, f.Thermal!.CellTemperatures_C.Count);
            Assert.Equal(10, f.Thermal.NtcTemperatures_C.Count);
        });
        Assert.Equal(ProtectionFault.DischargeOt, goodFrames[^1].Protection!.Fault);
        Assert.True(edgeFrames.Max(f => f.Thermal!.MaxDelta_C) > goodFrames.Max(f => f.Thermal!.MaxDelta_C) + 5.0);
    }
}
