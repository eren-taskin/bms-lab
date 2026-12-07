using Bms.Contracts;
using Bms.Core.Models;

namespace Bms.Core.Tests;

public class RintGroupModelTests
{
    private static readonly OcvCurve Ocv = new([0.0, 0.5, 1.0], [3.0, 3.6, 4.2], ParameterProvenance.TrainingAssumption, "test");

    [Theory]
    [Trait("Req", "SIM-003")]
    [InlineData(0.5, 0.0, 3.6)]
    [InlineData(0.5, 80.0, 3.6 - (80.0 / 8 * 0.01))]
    [InlineData(0.5, -72.0, 3.6 + (72.0 / 8 * 0.01))]
    [InlineData(0.25, 8.0, 3.3 - 0.01)]
    public void TerminalVoltage_MatchesAnalyticRint(double soc, double packCurrent, double expected)
    {
        var model = new RintGroupModel(Ocv, cellR0_Ohm: 0.01, parallel: 8);

        Assert.Equal(expected, model.TerminalVoltage(soc, packCurrent), 12);
    }

    [Fact]
    [Trait("Req", "SIM-003")]
    public void Ocv_IsClampedOutsideTable()
    {
        Assert.Equal(3.0, Ocv.Evaluate(-0.1));
        Assert.Equal(4.2, Ocv.Evaluate(1.1));
    }

    [Fact]
    [Trait("Req", "DATA-001")]
    public void Ocv_RejectsNonIncreasingSoc()
    {
        Assert.Throws<InvalidParameterException>(() =>
            new OcvCurve([0.0, 0.0], [3.0, 4.0], ParameterProvenance.TrainingAssumption, "x"));
    }
}
