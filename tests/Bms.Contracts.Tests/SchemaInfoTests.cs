using Bms.Contracts;

namespace Bms.Contracts.Tests;

public class SchemaInfoTests
{
    [Fact]
    [Trait("Req", "INF-002")]
    public void Version_IsSemanticVersion()
    {
        Assert.Matches(@"^\d+\.\d+\.\d+$", SchemaInfo.Version);
    }

    [Fact]
    [Trait("Req", "INF-002")]
    public void DataSource_HasTheFourModesFromThePlan()
    {
        Assert.Equal(
            ["Sim", "Pil", "Sil", "Meas", "Replay"],
            Enum.GetNames<DataSource>());
    }
}
