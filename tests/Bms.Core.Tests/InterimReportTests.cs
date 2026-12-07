using Bms.Contracts;
using Bms.Core.Parameters;

namespace Bms.Core.Tests;

/// <summary>Varsayilan degerler ara rapordaki sayilarla birebir ayni olmali.</summary>
public class InterimReportTests
{
    private readonly PackDefinition pack = PackDefinition.Default();

    [Fact]
    [Trait("Req", "DATA-002")]
    public void Topology_Is35S8P()
    {
        Assert.Equal(35, pack.Series);
        Assert.Equal(8, pack.Parallel);
    }

    [Fact]
    [Trait("Req", "DATA-002")]
    public void PackRatings_MatchReport()
    {
        Assert.Equal(24.0, pack.GroupCapacity_Ah, 12);
        Assert.Equal(126.0, pack.PackNominal_V, 12);
        Assert.Equal(147.0, pack.PackMax_V, 12);
        Assert.Equal(87.5, pack.PackMin_V, 12);
        Assert.Equal(72.0, pack.Parameters.Value(ParameterNames.ChargeCurrentMax_A));
        Assert.Equal(100.0, pack.Parameters.Value(ParameterNames.FuseRating_A));
        Assert.Equal(270e-6, pack.Parameters.Value(ParameterNames.DcLinkCapacitance_F));
    }

    [Fact]
    [Trait("Req", "DATA-002")]
    public void MeasurementChain_MatchesReport()
    {
        // Rapor: k = 62 kOhm / (5 x 1 MOhm + 62 kOhm) = 0,012248; 147 V -> 1,80 V
        Assert.Equal(0.012248, pack.DividerRatio, 6);
        Assert.Equal(1.80, pack.PackMax_V * pack.DividerRatio, 2);

        // Rapor: 41 x 0,33 mOhm = 13,53 mV/A
        Assert.Equal(13.53e-3, pack.CurrentSensitivity_VperA, 8);
    }

    [Fact]
    [Trait("Req", "DATA-002")]
    public void ReportValues_AreTaggedAsDocument_AndOthersAreNot()
    {
        Assert.All(InterimReport.Parameters, p => Assert.Equal(ParameterProvenance.Document, p.Provenance));
        Assert.All(TrainingAssumptions.Parameters, p => Assert.Equal(ParameterProvenance.TrainingAssumption, p.Provenance));
        Assert.Equal(ParameterProvenance.TrainingAssumption, TrainingAssumptions.LinearOcv.Provenance);
    }
}
