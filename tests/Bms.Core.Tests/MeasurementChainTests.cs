using Bms.Contracts;
using Bms.Core.Measurement;
using Bms.Core.Parameters;
using Bms.Core.Simulation;

namespace Bms.Core.Tests;

/// <summary>Olcum zinciri ara rapordaki hesaplari uretmeli (Denklem 1, Tablo 5, cozunurluk paragraflari).</summary>
public class MeasurementChainTests
{
    private static readonly MeasurementChain Chain = BmsConfiguration.Default().Chain;

    [Fact]
    [Trait("Req", "SIM-004")]
    public void ZeroCurrent_Is165V()
    {
        Assert.Equal(1.65, Chain.CurrentAdcInput(0), 12);
    }

    [Fact]
    [Trait("Req", "SIM-004")]
    public void CurrentChannel_MatchesEquation1()
    {
        Assert.Equal(13.53e-3, Chain.CurrentSensitivity_VperA, 12);
        Assert.Equal(0.806e-3, Chain.Adc.Lsb_V, 6);
        Assert.Equal(0.060, Chain.CurrentLsb_A, 3);
        Assert.Equal(122, Chain.CurrentRange_A, 0);
    }

    [Fact]
    [Trait("Req", "SIM-004")]
    public void VoltageChannel_MatchesTable5()
    {
        Assert.Equal(0.012248, Chain.DividerRatio, 6);
        Assert.Equal(0.066, Chain.PackLsb_V, 3);
        Assert.Equal(1.9e-3, Chain.PackLsb_V / 35, 4);

        var table = Chain.Summary().VoltageTable;
        Assert.Equal([87.5, 126, 147], table.Take(3).Select(p => Math.Round(p.Pack_V, 1)));
        Assert.Equal([1.07, 1.54, 1.80], table.Take(3).Select(p => Math.Round(p.Adc_V, 2)));
        Assert.Equal(163, table[3].Pack_V, 0);
        Assert.Equal(2.00, table[3].Adc_V, 2);
        Assert.All(table.Take(3), p => Assert.False(p.Saturated));
    }

    [Theory]
    [Trait("Req", "SIM-004")]
    [InlineData(0)]
    [InlineData(24)]
    [InlineData(-72)]
    [InlineData(100)]
    public void CurrentEstimate_WithinHalfLsb(double current)
    {
        var m = Chain.Sample(0, 126, current);

        Assert.False(m.CurrentSaturated);
        Assert.InRange(m.PackCurrent_A - current, -Chain.CurrentLsb_A / 2 - 1e-12, Chain.CurrentLsb_A / 2 + 1e-12);
    }

    [Theory]
    [Trait("Req", "SIM-004")]
    [InlineData(87.5)]
    [InlineData(126)]
    [InlineData(147)]
    public void VoltageEstimate_WithinHalfLsb(double pack)
    {
        var m = Chain.Sample(0, pack, 0);

        Assert.False(m.VoltageSaturated);
        Assert.InRange(m.PackVoltage_V - pack, -Chain.PackLsb_V / 2 - 1e-12, Chain.PackLsb_V / 2 + 1e-12);
    }

    [Fact]
    [Trait("Req", "SIM-004")]
    public void BeyondRange_Saturates()
    {
        var hiI = Chain.Sample(0, 126, 130);
        var loI = Chain.Sample(0, 126, -130);
        var hiV = Chain.Sample(0, 170, 0);

        Assert.True(hiI.CurrentSaturated);
        Assert.Equal(4095, hiI.CurrentCode);
        Assert.True(loI.CurrentSaturated);
        Assert.Equal(0, loI.CurrentCode);
        Assert.True(hiV.VoltageSaturated);
        Assert.Equal(Chain.PackFullScale_V, hiV.PackVoltage_V, 1);
    }

    [Fact]
    [Trait("Req", "DATA-001")]
    public void ChangedSetting_IsTaggedAsUserTrial()
    {
        var settings = BmsConfiguration.DefaultSettings(PackDefinition.Default()) with { DividerBottom_Ohm = 56e3 };

        var config = BmsConfiguration.Create(PackDefinition.Default(), settings);
        var p = config.Pack.Parameters[ParameterNames.DividerBottom_Ohm];

        Assert.Equal(ParameterProvenance.DesignProposal, p.Provenance);
        Assert.Equal(BmsConfiguration.UserTrialSource, p.SourceRef);
        Assert.Contains("62000", p.Note, StringComparison.Ordinal);
        Assert.Equal(ParameterProvenance.Document, config.Pack.Parameters[ParameterNames.CellOvTrip_V].Provenance);
    }

    [Fact]
    public void InvalidSettings_Rejected()
    {
        var d = BmsConfiguration.DefaultSettings(PackDefinition.Default());

        Assert.Throws<InvalidParameterException>(() => BmsConfiguration.Create(PackDefinition.Default(), d with { CellUvTrip_V = 4.3 }));
        Assert.Throws<InvalidParameterException>(() => BmsConfiguration.Create(PackDefinition.Default(), d with { DividerBottom_Ohm = 0 }));
        Assert.Throws<InvalidParameterException>(() => BmsConfiguration.StepsPer(0.015, 0.01, "x"));
    }
}
