using Bms.Contracts;
using Bms.Core.Parameters;
using Bms.Core.Protection;
using Bms.Core.Simulation;
using Bms.Core.Thermal;

namespace Bms.Core.Tests;

/// <summary>
/// Faz 2c: 280 hucrelik fiziksel paket topolojisi (4x8S8P + 1x3S8P), 2B termal ag (lab varsayimi),
/// NTC yerlesimine bagli kor nokta ve OT/UT korumasi testleri (PHY-001, PHY-002, SIM-008).
/// </summary>
public class PhysicalPackThermalTests
{
    private static readonly PackDefinition Pack = PackDefinition.Default();
    private static readonly PackSimulator Simulator = new(Pack, TrainingAssumptions.LinearOcv);

    [Fact]
    [Trait("Req", "PHY-001")]
    public void Topology_Is4x8S8P_Plus_1x3S8P_Total280Cells_WithUnfinalizedSlaveAfe()
    {
        var topo = PackTopology.ForPack(Pack);
        var layout = topo.ToLayoutDto(Pack);

        Assert.Equal(280, layout.TotalCells);
        Assert.Equal(5, layout.Modules.Count);
        Assert.Equal([8, 8, 8, 8, 3], layout.Modules.Select(m => m.SeriesCount));
        Assert.All(layout.Modules, m =>
        {
            Assert.Equal(8, m.ParallelCount);
            Assert.False(m.SlaveAfeFinalized);
        });
        Assert.Equal(2, layout.MinNtcPerModule);
        Assert.Equal(10, layout.DefaultNtcPlacements.Count);

        // Her modulde en az 2 NTC: biri ic (merkez), biri dis (kenar).
        for (var m = 0; m < 5; m++)
        {
            var modNtcs = layout.DefaultNtcPlacements.Where(n => n.ModuleIndex == m).ToList();
            Assert.Equal(2, modNtcs.Count);
            var mod = layout.Modules[m];
            Assert.Contains(modNtcs, n => n.LocalRow > 0 && n.LocalRow < mod.SeriesCount - 1 && n.ParallelCol > 0 && n.ParallelCol < mod.ParallelCount - 1);
            Assert.Contains(modNtcs, n => n.LocalRow == 0 || n.LocalRow == mod.SeriesCount - 1 || n.ParallelCol == 0 || n.ParallelCol == mod.ParallelCount - 1);
        }
    }

    [Fact]
    [Trait("Req", "DATA-001")]
    [Trait("Req", "SIM-008")]
    public void ReportTemperatureLimits_AreDocument_AndThermalNetworkParams_AreTrainingAssumptions()
    {
        var all = Pack.Parameters;

        Assert.Equal(ParameterProvenance.Document, all[ParameterNames.ChargeTempMin_C].Provenance);
        Assert.Equal(0.0, all.Value(ParameterNames.ChargeTempMin_C));
        Assert.Equal(ParameterProvenance.Document, all[ParameterNames.ChargeTempMax_C].Provenance);
        Assert.Equal(45.0, all.Value(ParameterNames.ChargeTempMax_C));
        Assert.Equal(ParameterProvenance.Document, all[ParameterNames.DischargeTempMax_C].Provenance);
        Assert.Equal(60.0, all.Value(ParameterNames.DischargeTempMax_C));

        foreach (var name in new[]
        {
            ParameterNames.CellThermalCap_JperK,
            ParameterNames.CellToCellConductance_WperK,
            ParameterNames.AmbientBaseConductance_WperK,
            ParameterNames.AmbientEdgeConductance_WperK,
            ParameterNames.CellThermalExtraResistance_Ohm,
            ParameterNames.NtcTimeConstant_s,
        })
        {
            Assert.Equal(ParameterProvenance.TrainingAssumption, all[name].Provenance);
        }
    }

    [Theory]
    [Trait("Req", "SIM-008")]
    [InlineData(20.0, 59.9, 25.0, ProtectionFault.None)]
    [InlineData(20.0, 60.0, 25.0, ProtectionFault.DischargeOt)]
    [InlineData(0.0, 60.0, 25.0, ProtectionFault.DischargeOt)]
    [InlineData(-0.2, 50.0, 25.0, ProtectionFault.None)]       // olu bant icinde sarj sayilmaz
    [InlineData(-10.0, 44.9, 25.0, ProtectionFault.None)]
    [InlineData(-10.0, 45.0, 25.0, ProtectionFault.ChargeOt)]
    [InlineData(-10.0, 20.0, 0.0, ProtectionFault.None)]
    [InlineData(-10.0, 20.0, -0.01, ProtectionFault.ChargeUt)]
    [InlineData(20.0, 20.0, -5.0, ProtectionFault.None)]       // desarjda 0 C alti sarj UT degildir
    public void TemperatureThresholds_MatchTable2(double currentA, double maxC, double minC, ProtectionFault expected)
    {
        var limits = BmsConfiguration.Default().Limits;

        Assert.Equal(expected, SoftwareProtection.Check(limits, 3.7, 3.6, currentA, maxC, minC));
    }

    [Fact]
    [Trait("Req", "SIM-008")]
    [Trait("Req", "PHY-002")]
    public void DischargeOt_CenterNtcTripsPromptly_WhileWrongPlacementCausesBlindSpotAndDelayedOrMissedTrip()
    {
        var topo = PackTopology.ForPack(Pack);
        var scenario = ScenarioLibrary.Find("desarj-ot")!.Scenario;

        var goodRec = Simulator.Run(scenario, ntcPlacements: topo.DefaultNtcPlacements());
        var goodProt = goodRec.Frames[^1].Protection!;

        // 1 hucre yanina kaydirilmis NTC (M2-M: (3,3) -> (3,2))
        var shifted = topo.DefaultNtcPlacements()
            .Select(n => n.Id == "M2-M" ? n with { ParallelCol = 2 } : n)
            .ToList();
        var shiftedRec = Simulator.Run(scenario, ntcPlacements: shifted);
        var shiftedProt = shiftedRec.Frames[^1].Protection!;

        // Yanlis yerlesim: yalniz kenar NTC'leri
        var edgeRec = Simulator.Run(scenario, ntcPlacements: topo.EdgeOnlyNtcPlacements());
        var edgeProt = edgeRec.Frames[^1].Protection!;

        // 1. Dogru (merkez + kenar) yerlesim 60 C desarj OT'yi hizla yakalar.
        Assert.Equal(ProtectionFault.DischargeOt, goodProt.Fault);
        Assert.False(goodProt.ContactorClosed);
        Assert.NotNull(goodProt.ConditionAt_s);
        Assert.NotNull(goodProt.TripAt_s);
        var goodDelay = goodProt.TripAt_s!.Value - goodProt.ConditionAt_s!.Value;
        Assert.InRange(goodDelay, 0, 4.0);

        // 2. 1 hucre kaydirma bile algilamayi belirgin geciktirir veya kor noktayi buyutur.
        var goodPeakDelta = goodRec.Frames.Max(f => f.Thermal!.MaxDelta_C);
        var shiftedPeakDelta = shiftedRec.Frames.Max(f => f.Thermal!.MaxDelta_C);
        Assert.True(shiftedPeakDelta > goodPeakDelta + 1.0, $"Kaydirilan NTC kor noktasi ({shiftedPeakDelta:F2} C) merkezden ({goodPeakDelta:F2} C) buyuk olmali.");
        if (shiftedProt.TripAt_s is not null)
        {
            Assert.True(shiftedProt.TripAt_s.Value - shiftedProt.ConditionAt_s!.Value > goodDelay + 3.0);
        }

        // 3. Yalniz kenar yerlesimi: gercek esik asilir ama NTC kor noktasi cok buyur; gec algilama veya hic acmama.
        Assert.NotNull(edgeProt.ConditionAt_s);
        var edgePeakTrue = edgeRec.Frames.Max(f => f.Thermal!.TrueMax_C);
        var edgePeakDelta = edgeRec.Frames.Max(f => f.Thermal!.MaxDelta_C);
        Assert.True(edgePeakTrue > 64.0, $"Kenar yerlesiminde gercek hucre 64 C'yi asmali ({edgePeakTrue:F2} C).");
        Assert.True(edgePeakDelta > 6.0, $"Kenar yerlesiminde kor nokta > 6 C olmali ({edgePeakDelta:F2} C).");
        Assert.True(
            edgeProt.TripAt_s is null || (edgeProt.TripAt_s.Value - edgeProt.ConditionAt_s!.Value) > goodDelay + 15.0,
            "Kenar NTC yerlesiminde OT korumasi ciddi gecikmeli veya hic tetiklenmemis olmali.");
    }

    [Fact]
    [Trait("Req", "SIM-008")]
    public void ChargeOt_And_ColdChargeUt_TripAccordingToTable2()
    {
        var chargeOtRec = Simulator.Run(ScenarioLibrary.Find("sarj-ot")!.Scenario);
        var otProt = chargeOtRec.Frames[^1].Protection!;
        Assert.Equal(ProtectionFault.ChargeOt, otProt.Fault);
        Assert.False(otProt.ContactorClosed);
        Assert.NotNull(otProt.ConditionAt_s);
        Assert.InRange(otProt.TripAt_s!.Value - otProt.ConditionAt_s!.Value, 0, 5.0);

        var coldRec = Simulator.Run(ScenarioLibrary.Find("soguk-sarj-ut")!.Scenario);
        var utProt = coldRec.Frames[^1].Protection!;
        Assert.Equal(ProtectionFault.ChargeUt, utProt.Fault);
        Assert.False(utProt.ContactorClosed);
        // Ilk 1 s dinlenme; sarj t=1.0 s'de baslayinca <= 100 ms icinde acmali.
        Assert.InRange(utProt.ConditionAt_s!.Value, 0.99, 1.05);
        Assert.InRange(utProt.TripAt_s!.Value - utProt.ConditionAt_s!.Value, 0, 0.100);
    }

    [Fact]
    [Trait("Req", "SIM-001")]
    [Trait("Req", "PHY-002")]
    public void NtcPlacement_IsDeterministic_AndChangesSessionId()
    {
        var topo = PackTopology.ForPack(Pack);
        var scenario = ScenarioLibrary.Find("desarj-ot")!.Scenario;

        var a = Simulator.Run(scenario, ntcPlacements: topo.DefaultNtcPlacements());
        var b = Simulator.Run(scenario, ntcPlacements: topo.DefaultNtcPlacements());
        var c = Simulator.Run(scenario, ntcPlacements: topo.EdgeOnlyNtcPlacements());

        Assert.Equal(a.SessionId, b.SessionId);
        Assert.Equal(TelemetryCsv.Write(a), TelemetryCsv.Write(b));
        Assert.NotEqual(a.SessionId, c.SessionId);
    }

    [Fact]
    [Trait("Req", "PHY-002")]
    public void InvalidNtcPlacement_ThrowsInvalidParameter()
    {
        var topo = PackTopology.ForPack(Pack);
        var bad = new List<NtcPlacement> { new("X", "Bad", ModuleIndex: 4, LocalRow: 5, ParallelCol: 0) }; // M5 yalniz 3 satir

        Assert.Throws<InvalidParameterException>(() => topo.ValidatePlacements(bad));
        Assert.Throws<InvalidParameterException>(() => topo.ValidatePlacements([]));
    }
}
