using Bms.Core.Estimation;

namespace Bms.Core.Tests;

public class CoulombCounterTests
{
    [Fact]
    [Trait("Req", "SIM-002")]
    public void ConstantDischarge_At1C_EmptiesPackInOneHour()
    {
        // 24 Ah paket, 24 A sabit desarj, 1 ms adim, 3600 s
        var counter = new CoulombCounter(24.0, 1.0);
        for (var k = 0; k < 3_600_000; k++)
        {
            counter.Step(24.0, 1e-3);
        }

        Assert.Equal(0.0, counter.Soc, 6);
    }

    [Fact]
    [Trait("Req", "SIM-002")]
    public void NegativeCurrent_Charges()
    {
        var counter = new CoulombCounter(24.0, 0.5);
        counter.Step(-24.0, 1800);

        Assert.Equal(1.0, counter.Soc, 12);
    }

    [Fact]
    [Trait("Req", "SIM-002")]
    public void Soc_IsClampedToZeroAndOne()
    {
        var counter = new CoulombCounter(24.0, 0.1);
        counter.Step(240, 3600);
        Assert.Equal(0.0, counter.Soc);

        counter.Step(-240, 3600);
        Assert.Equal(1.0, counter.Soc);
    }
}
