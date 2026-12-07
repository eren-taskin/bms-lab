using System.Net.Http.Json;
using Bms.Contracts;

namespace Bms.Server.IntegrationTests;

public class HealthEndpointTests(BmsServerFactory factory) : IClassFixture<BmsServerFactory>
{
    [Fact]
    [Trait("Req", "INF-003")]
    public async Task Health_ReturnsOkAndSchemaVersion()
    {
        using var client = factory.CreateClient();

        var body = await client.GetFromJsonAsync<HealthResponse>("/api/health");

        Assert.NotNull(body);
        Assert.Equal("ok", body.Status);
        Assert.Equal(SchemaInfo.Version, body.SchemaVersion);
    }
}
