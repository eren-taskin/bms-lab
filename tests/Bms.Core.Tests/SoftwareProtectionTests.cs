using Bms.Contracts;
using Bms.Core.Parameters;
using Bms.Core.Protection;
using Bms.Core.Simulation;

namespace Bms.Core.Tests;

public class SoftwareProtectionTests
{
    private static readonly ProtectionLimits Report = BmsConfiguration.Default().Limits;
    private static readonly PackSimulator Simulator = new(PackDefinition.Default(), TrainingAssumptions.LinearOcv);

    [Fact]
    [Trait("Req", "SIM-006")]
    public void DefaultLimits_AreTable2()
    {
        Assert.Equal(new ProtectionLimits(4.22, 2.50, 72), Report);
    }

    [Theory]
    [Trait("Req", "SIM-006")]
    [InlineData(4.2199, 3.0, 0, ProtectionFault.None)]
    [InlineData(4.22, 3.0, 0, ProtectionFault.CellOv)]
    [InlineData(4.0, 2.5001, 0, ProtectionFault.None)]
    [InlineData(4.0, 2.50, 0, ProtectionFault.CellUv)]
    [InlineData(4.0, 3.0, -72, ProtectionFault.None)]
    [InlineData(4.0, 3.0, -72.06, ProtectionFault.ChargeOc)]
    [InlineData(4.0, 3.0, 100, ProtectionFault.None)]
    public void Thresholds_JustBelowAndAt(double max, double min, double current, ProtectionFault expected)
    {
        Assert.Equal(expected, SoftwareProtection.Check(Report, max, min, current));
    }

    [Fact]
    [Trait("Req", "SIM-006")]
    public void Trip_IsLatched()
    {
        var p = new SoftwareProtection(Report, enabled: true);
        p.Evaluate(1.0, 4.25, 3.0, 0);
        p.Evaluate(1.02, 4.0, 3.0, 0);

        Assert.False(p.ContactorClosed);
        Assert.Equal(ProtectionFault.CellOv, p.Fault);
        Assert.Equal(1.0, p.TripAt_s);
    }

    [Theory]
    [Trait("Req", "SIM-006")]
    [InlineData("sarj-ov", ProtectionFault.CellOv)]
    [InlineData("sarj-asiri-akim", ProtectionFault.ChargeOc)]
    [InlineData("derin-desarj-uv", ProtectionFault.CellUv)]
    public void FaultScenarios_TripWithinTable2Target(string presetId, ProtectionFault expected)
    {
        var rec = Simulator.Run(ScenarioLibrary.Find(presetId)!.Scenario);
        var last = rec.Frames[^1].Protection!;

        Assert.Equal(expected, last.Fault);
        Assert.False(last.ContactorClosed);
        Assert.NotNull(last.ConditionAt_s);
        var latency = last.TripAt_s!.Value - last.ConditionAt_s!.Value;
        Assert.InRange(latency, 0, 0.100);

        // Kontaktor acildiktan sonra paket akimi sifir.
        Assert.All(rec.Frames.Where(f => f.T_s > last.TripAt_s), f => Assert.Equal(0, f.PackCurrent_A));
    }

    [Fact]
    [Trait("Req", "SIM-006")]
    public void DisabledProtection_NeverOpensContactor()
    {
        var settings = BmsConfiguration.DefaultSettings(PackDefinition.Default()) with { ProtectionEnabled = false };

        var rec = Simulator.Run(ScenarioLibrary.Find("sarj-ov")!.Scenario, settings);
        var last = rec.Frames[^1].Protection!;

        Assert.True(last.ContactorClosed);
        Assert.NotNull(last.ConditionAt_s);
        Assert.True(rec.Frames.Max(f => f.GroupVoltages_V.Max()) > 4.22);
    }

    [Fact]
    [Trait("Req", "SIM-001")]
    public void DifferentSettings_GiveDifferentSession()
    {
        var s = ScenarioLibrary.Find("sabit-1c")!.Scenario;
        var d = BmsConfiguration.DefaultSettings(PackDefinition.Default());

        Assert.NotEqual(Simulator.Run(s).SessionId, Simulator.Run(s, d with { CellOvTrip_V = 4.25 }).SessionId);
        Assert.Equal(Simulator.Run(s).SessionId, Simulator.Run(s, d).SessionId);
    }
}
