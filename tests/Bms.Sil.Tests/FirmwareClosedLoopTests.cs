using Bms.Contracts;
using Bms.Core.Parameters;
using Bms.Core.Simulation;

namespace Bms.Sil.Tests;

public sealed class FirmwareClosedLoopTests : IDisposable
{
    private readonly FirmwareCopy fw = new();

    public void Dispose() => fw.Dispose();

    private TelemetryRecording Run(string presetId, SilOptions? options = null, IReadOnlyList<NtcPlacement>? ntcPlacements = null)
    {
        var build = fw.Builder.Build();
        Assert.True(build.Result.Ok, build.Result.Output);
        var preset = ScenarioLibrary.Find(presetId)!;
        var config = BmsConfiguration.Default();
        using var controller = new FirmwareController(build.ExecutablePath!, preset.Scenario.InitialSoc, options ?? SilDefaults.Options, config.Chain);
        Assert.Equal(["protect", "measure", "soc", "can", "balance"], controller.Tasks.Select(t => t.Name));
        return new PackSimulator(config.Pack, TrainingAssumptions.LinearOcv).Run(preset.Scenario, config, controller, build.SourceHash, ntcPlacements);
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public void FirmwareClosesContactor_AfterFirstMeasurement()
    {
        var rec = Run("sabit-1c");

        Assert.Equal(DataSource.Sil, rec.Source);
        Assert.False(rec.Frames[0].Protection!.ContactorClosed);
        Assert.True(rec.Frames[^2].Protection!.ContactorClosed);
        Assert.Equal(ProtectionFault.None, rec.Frames[^1].Protection!.Fault);
    }

    [Fact]
    [Trait("Req", "EMB-006")]
    public void BlockStatistics_MatchTheSignal()
    {
        var noNoise = SilDefaults.Options with { NoiseLsb = 0 };
        var rec = Run("sabit-1c", noNoise);
        var lsb = BmsConfiguration.Default().Chain.CurrentLsb_A;

        var steady = rec.Frames.Where(f => f.T_s > 1 && f.T_s < 119).ToList();
        Assert.All(steady, f =>
        {
            Assert.InRange(f.Measured!.PackCurrent_A - 24, -lsb, lsb);
            Assert.InRange(f.Firmware!.CurrentRippleRms_A, (2 / Math.Sqrt(2)) * 0.98, (2 / Math.Sqrt(2)) * 1.02);
            Assert.InRange(f.Firmware.CurrentMax_A - 26, -2 * lsb, 2 * lsb);
            Assert.InRange(f.Firmware.CurrentMin_A - 22, -2 * lsb, 2 * lsb);
        });
    }

    [Theory]
    [Trait("Req", "EMB-006")]
    [InlineData(3.20)]
    [InlineData(3.40)]
    public void CurrentOffset_StaysRatiometric_WhenVddaDrifts(double vdda)
    {
        // Ofset VDDA/2 (ara rapor: 47k/47k bolucu). Volt olarak cikarilsaydi 3,20 V'ta hata -3,7 A olurdu.
        var rec = Run("sabit-1c", SilDefaults.Options with { NoiseLsb = 0, RippleAmp_A = 0, Vdda_V = vdda });
        var lsb = BmsConfiguration.Default().Chain.CurrentLsb_A;

        Assert.All(rec.Frames.Where(f => f.T_s > 1 && f.T_s < 119), f =>
        {
            Assert.InRange(f.Measured!.PackCurrent_A - 24, -1.5 * lsb, 1.5 * lsb);
            Assert.InRange(f.Measured.PackVoltage_V - f.PackVoltage_V, -0.2, 0.2);
        });
    }

    [Fact]
    [Trait("Req", "EMB-006")]
    public void FirmwareSoc_TracksModelSoc()
    {
        var rec = Run("surus-sarj");

        Assert.All(rec.Frames, f => Assert.InRange(f.Firmware!.Soc - f.PackSoc, -2e-4, 2e-4));
    }

    [Theory]
    [Trait("Req", "SIM-006")]
    [Trait("Req", "EMB-005")]
    [InlineData("sarj-ov", ProtectionFault.CellOv)]
    [InlineData("sarj-asiri-akim", ProtectionFault.ChargeOc)]
    [InlineData("derin-desarj-uv", ProtectionFault.CellUv)]
    public void FirmwareProtection_TripsWithinTable2Target(string presetId, ProtectionFault expected)
    {
        var rec = Run(presetId);
        var last = rec.Frames[^1].Protection!;

        Assert.Equal(expected, last.Fault);
        Assert.False(last.ContactorClosed);
        Assert.Equal(FirmwareState.Fault, rec.Frames[^1].Firmware!.State);
        Assert.InRange(last.TripAt_s!.Value - last.ConditionAt_s!.Value, 0, 0.100);
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public void UserChangeToThreshold_ChangesBehaviour()
    {
        fw.Replace("core/bms_config.h", "#define BMS_CELL_OV_TRIP_V          BMS_REPORT_CELL_OV_TRIP_V", "#define BMS_CELL_OV_TRIP_V          4.30f");

        var rec = Run("sarj-ov");

        Assert.Equal(ProtectionFault.None, rec.Frames[^1].Protection!.Fault);
        Assert.True(rec.Frames.Max(f => f.GroupVoltages_V.Max()) > 4.22);
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public void Crash_IsReportedNotHung()
    {
        fw.Replace("core/bms_protect.c", "    if (s_state == BMS_STATE_FAULT) {", "    if (now_ms == 500) { volatile int *p = 0; *p = 1; }\n    if (s_state == BMS_STATE_FAULT) {");

        var ex = Assert.Throws<FirmwareRuntimeException>(() => Run("sabit-1c"));
        Assert.Contains("sonlandi", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public void InfiniteLoop_TimesOut()
    {
        fw.Replace("core/bms_protect.c", "    if (s_state == BMS_STATE_FAULT) {", "    while (now_ms == 300) { }\n    if (s_state == BMS_STATE_FAULT) {");

        var ex = Assert.Throws<FirmwareRuntimeException>(() => Run("sabit-1c"));
        Assert.Contains("cevap vermedi", ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public void Printf_GoesToConsole()
    {
        fw.Replace("core/bms_protect.c", "        s_state = BMS_STATE_FAULT;", "        s_state = BMS_STATE_FAULT;\n        printf(\"TRIP %d at %u\\n\", (int)f, (unsigned)now_ms);");
        fw.Replace("core/bms_protect.c", "#include \"bms_hal.h\"", "#include \"bms_hal.h\"\n#include <stdio.h>");
        var build = fw.Builder.Build();
        Assert.True(build.Result.Ok, build.Result.Output);
        var preset = ScenarioLibrary.Find("sarj-ov")!;
        var config = BmsConfiguration.Default();
        using var controller = new FirmwareController(build.ExecutablePath!, preset.Scenario.InitialSoc, SilDefaults.Options, config.Chain);

        new PackSimulator(config.Pack, TrainingAssumptions.LinearOcv).Run(preset.Scenario, config, controller, build.SourceHash);

        Assert.Contains(controller.Console, l => l.StartsWith("TRIP 1 at ", StringComparison.Ordinal));
    }

    [Fact]
    [Trait("Req", "SIM-008")]
    [Trait("Req", "PHY-002")]
    [Trait("Req", "EMB-005")]
    public void FirmwareThermalProtection_TripsOnOtAndUt_AndShowsBlindSpotWhenEdgeOnly()
    {
        var topo = Bms.Core.Thermal.PackTopology.ForPack(PackDefinition.Default());

        var goodOt = Run("desarj-ot", ntcPlacements: topo.DefaultNtcPlacements());
        Assert.Equal(ProtectionFault.DischargeOt, goodOt.Frames[^1].Protection!.Fault);
        Assert.False(goodOt.Frames[^1].Protection!.ContactorClosed);
        Assert.Equal(FirmwareState.Fault, goodOt.Frames[^1].Firmware!.State);

        var edgeOt = Run("desarj-ot", ntcPlacements: topo.EdgeOnlyNtcPlacements());
        Assert.True(edgeOt.Frames.Max(f => f.Thermal!.MaxDelta_C) > 6.0);
        Assert.True(
            edgeOt.Frames[^1].Protection!.TripAt_s is null ||
            edgeOt.Frames[^1].Protection!.TripAt_s > goodOt.Frames[^1].Protection!.TripAt_s!.Value + 15.0);

        var chargeOt = Run("sarj-ot");
        Assert.Equal(ProtectionFault.ChargeOt, chargeOt.Frames[^1].Protection!.Fault);
        Assert.Equal(FirmwareState.Fault, chargeOt.Frames[^1].Firmware!.State);

        var chargeUt = Run("soguk-sarj-ut");
        Assert.Equal(ProtectionFault.ChargeUt, chargeUt.Frames[^1].Protection!.Fault);
        Assert.Equal(FirmwareState.Fault, chargeUt.Frames[^1].Firmware!.State);
    }
}
