using System.Net.Http.Json;
using Bms.Contracts;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Bms.Server.IntegrationTests;

public class HealthEndpointTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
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
