using Bms.Contracts;
using Bms.Core.Parameters;
using Bms.Core.Simulation;

namespace Bms.Core.Tests;

public class PackSimulatorTests
{
    private static readonly PackSimulator Simulator = new(PackDefinition.Default(), TrainingAssumptions.LinearOcv);

    private static Scenario DriveScenario(int seed = 1) => new(
        "surus-sarj",
        Dt_s: 0.01,
        new CurrentProfile([new(5, 20), new(2, 80), new(3, -36), new(2, 0)]),
        InitialSoc: 0.65,
        Seed: seed,
        OutputEvery: 10);

    [Fact]
    [Trait("Req", "SIM-001")]
    public void SameScenario_ProducesByteIdenticalCsv()
    {
        var first = TelemetryCsv.Write(Simulator.Run(DriveScenario()));
        var second = TelemetryCsv.Write(Simulator.Run(DriveScenario()));

        Assert.Equal(first, second);
    }

    [Fact]
    [Trait("Req", "SIM-001")]
    public void FramesAreSimModeWithConsecutiveSequence()
    {
        var rec = Simulator.Run(DriveScenario());

        Assert.Equal(DataSource.Sim, rec.Source);
        Assert.Equal(Enumerable.Range(0, rec.Frames.Count).Select(i => (long)i), rec.Frames.Select(f => f.Seq));
        Assert.Equal(12.0, rec.Frames[^1].T_s, 9);
    }

    [Fact]
    [Trait("Req", "SIM-002")]
    public void PackSoc_FollowsCoulombCountOfProfile()
    {
        var rec = Simulator.Run(DriveScenario());

        // Net yuk: 5*20 + 2*80 - 3*36 = 152 As; 24 Ah = 86400 As
        var expected = 0.65 - (152.0 / 86400.0);
        Assert.Equal(expected, rec.Frames[^1].PackSoc, 9);
    }

    [Fact]
    [Trait("Req", "SIM-003")]
    public void PackVoltage_IsSumOf35GroupRintVoltages()
    {
        var pack = PackDefinition.Default();
        var rec = Simulator.Run(new Scenario("sabit", 0.01, CurrentProfile.Constant(24, 10), 0.5));
        var first = rec.Frames[0];

        var groupOcv = TrainingAssumptions.LinearOcv.Evaluate(0.5);
        var expectedGroup = groupOcv - (24.0 / pack.Parallel * pack.Parameters.Value(ParameterNames.CellR0_Ohm));

        Assert.Equal(35, first.GroupVoltages_V.Count);
        Assert.All(first.GroupVoltages_V, v => Assert.Equal(expectedGroup, v, 12));
        Assert.Equal(35 * expectedGroup, first.PackVoltage_V, 9);
    }
}
