using System.Net;
using System.Net.Http.Json;
using Bms.Contracts;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;

namespace Bms.Server.IntegrationTests;

public class BmsEndpointTests(BmsServerFactory factory) : IClassFixture<BmsServerFactory>
{
    [Fact]
    [Trait("Req", "SIM-006")]
    public async Task Defaults_AreReportValues()
    {
        using var client = factory.CreateClient();

        var d = await client.GetFromJsonAsync<BmsSettings>("/api/bms/defaults", ContractJson.Options);

        Assert.Equal(new BmsSettings(62e3, 4.22, 2.50, 72, 0.010, 0.020, true), d);
    }

    [Fact]
    [Trait("Req", "SIM-004")]
    public async Task MeasurementChain_FollowsDividerSetting()
    {
        using var client = factory.CreateClient();
        var d = (await client.GetFromJsonAsync<BmsSettings>("/api/bms/defaults", ContractJson.Options))!;

        var report = await Post(client, d);
        var smaller = await Post(client, d with { DividerBottom_Ohm = 56e3 });
        var bad = await client.PostAsJsonAsync("/api/bms/measurement-chain", d with { CellUvTrip_V = 5 }, ContractJson.Options);

        Assert.Equal(0.066, report.PackLsb_V, 3);
        Assert.True(smaller.PackLsb_V > report.PackLsb_V);
        Assert.True(smaller.PackFullScale_V > report.PackFullScale_V);
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }

    [Fact]
    [Trait("Req", "SIM-006")]
    public async Task StreamRun_WithBadSettings_IsRejected()
    {
        await using var connection = factory.ConnectHub();
        await connection.StartAsync();
        var bad = new BmsSettings(62e3, 4.22, 2.5, 72, 0.015, 0.02, true);

        var ex = await Assert.ThrowsAsync<HubException>(async () =>
        {
            await foreach (var _ in connection.StreamAsync<TelemetryFrame>("StreamRun", new RunRequest("sabit-1c", 0, bad)))
            {
            }
        });
        Assert.Contains("tam kati", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    [Trait("Req", "SIM-006")]
    public async Task StreamRun_OvScenario_StreamsTrip()
    {
        await using var connection = factory.ConnectHub();
        await connection.StartAsync();

        var frames = new List<TelemetryFrame>();
        await foreach (var f in connection.StreamAsync<TelemetryFrame>("StreamRun", new RunRequest("sarj-ov", 0)))
        {
            frames.Add(f);
        }

        Assert.All(frames, f => Assert.NotNull(f.Measured));
        Assert.Equal(ProtectionFault.CellOv, frames[^1].Protection!.Fault);
        Assert.Contains(frames, f => f.Protection!.ContactorClosed);
        Assert.False(frames[^1].Protection!.ContactorClosed);
    }

    private static async Task<MeasurementChainSummary> Post(HttpClient client, BmsSettings s)
    {
        var r = await client.PostAsJsonAsync("/api/bms/measurement-chain", s, ContractJson.Options);
        r.EnsureSuccessStatusCode();
        return (await r.Content.ReadFromJsonAsync<MeasurementChainSummary>(ContractJson.Options))!;
    }
}
