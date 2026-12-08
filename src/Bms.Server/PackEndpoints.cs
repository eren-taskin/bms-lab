using Bms.Core.Parameters;
using Bms.Core.Thermal;

namespace Bms.Server;

/// <summary>Fiziksel paket topolojisi, varsayilan NTC yerlesimleri ve termal lab varsayimlari.</summary>
public static class PackEndpoints
{
    public static void MapPackEndpoints(this WebApplication app)
    {
        app.MapGet("/api/pack/layout", () =>
        {
            var pack = PackDefinition.Default();
            return PackTopology.ForPack(pack).ToLayoutDto(pack);
        });
    }
}
