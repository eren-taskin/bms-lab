using Bms.Contracts;

namespace Bms.Contracts.Tests;

public class TelemetryCsvTests
{
    [Fact]
    [Trait("Req", "UI-001")]
    public void ReadAfterWrite_GivesIdenticalValues()
    {
        var rec = ContractSamples.Recording;

        var back = TelemetryCsv.Read(TelemetryCsv.Write(rec), rec.SessionId);

        Assert.Equal(rec.Source, back.Source);
        Assert.Equal(rec.Frames.Count, back.Frames.Count);
        for (var i = 0; i < rec.Frames.Count; i++)
        {
            var a = rec.Frames[i];
            var b = back.Frames[i];
            Assert.Equal(a with { GroupVoltages_V = [] }, b with { GroupVoltages_V = [] });
            Assert.Equal(a.GroupVoltages_V, b.GroupVoltages_V);
        }
    }

    [Fact]
    [Trait("Req", "UI-001")]
    public void Read_AcceptsWindowsLineEndings()
    {
        var csv = TelemetryCsv.Write(ContractSamples.Recording).Replace("\n", "\r\n", StringComparison.Ordinal);

        Assert.Equal(3, TelemetryCsv.Read(csv, Guid.Empty).Frames.Count);
    }

    [Theory]
    [Trait("Req", "UI-001")]
    [InlineData("a,b\n1,2\n", "basligi")]
    [InlineData("seq,t_s,source,pack_voltage_V,pack_current_A,pack_soc\n0,0,Sim,1,2\n", "Satir 2")]
    [InlineData("seq,t_s,source,pack_voltage_V,pack_current_A,pack_soc\n0,0,Lab,1,2,0.5\n", "kip")]
    [InlineData("seq,t_s,source,pack_voltage_V,pack_current_A,pack_soc\n0,0,Sim,1,2,x\n", "sayi")]
    [InlineData("seq,t_s,source,pack_voltage_V,pack_current_A,pack_soc\n", "veri satiri")]
    public void Read_RejectsMalformedCsv(string csv, string expected)
    {
        var ex = Assert.Throws<FormatException>(() => TelemetryCsv.Read(csv, Guid.Empty));
        Assert.Contains(expected, ex.Message, StringComparison.Ordinal);
    }

    [Fact]
    [Trait("Req", "DATA-003")]
    public void Read_RejectsMixedModes()
    {
        const string csv = "seq,t_s,source,pack_voltage_V,pack_current_A,pack_soc\n0,0,Sim,1,2,0.5\n1,0.1,Meas,1,2,0.5\n";

        Assert.Throws<FormatException>(() => TelemetryCsv.Read(csv, Guid.Empty));
    }
}

public class TelemetryCsvCompatibilityTests
{
    [Fact]
    [Trait("Req", "UI-001")]
    public void ExtendedColumns_RoundTripMeasurementAndProtection()
    {
        var rec = ContractSamples.Recording;

        var back = TelemetryCsv.Read(TelemetryCsv.Write(rec), rec.SessionId);

        Assert.Equal(rec.Frames.Select(f => f.Measured), back.Frames.Select(f => f.Measured));
        Assert.Equal(rec.Frames.Select(f => f.Protection), back.Frames.Select(f => f.Protection));
        Assert.Equal(rec.Frames.Select(f => f.Firmware), back.Frames.Select(f => f.Firmware));
    }

    [Fact]
    [Trait("Req", "UI-001")]
    public void PhaseOneCsv_WithoutMeasurementColumns_StillReads()
    {
        const string csv = "seq,t_s,source,pack_voltage_V,pack_current_A,pack_soc,v01_V\n0,0,Sim,126,0,0.5,3.6\n1,0.05,Sim,125.9,20,0.4999,3.597\n";

        var rec = TelemetryCsv.Read(csv, Guid.Empty);

        Assert.Equal(2, rec.Frames.Count);
        Assert.All(rec.Frames, f => Assert.Null(f.Measured));
        Assert.Equal([3.597], rec.Frames[1].GroupVoltages_V);
    }

    [Fact]
    [Trait("Req", "DATA-003")]
    public void OlderSchemaFrame_UpgradesWithoutChangingValues()
    {
        var old = ContractSamples.TelemetryFrame with { SchemaVersion = "0.1.0", Measured = null, Protection = null };

        var up = TelemetryRecording.UpgradeToCurrent(old);

        Assert.Equal(SchemaInfo.Version, up.SchemaVersion);
        Assert.Equal(old.PackVoltage_V, up.PackVoltage_V);
        Assert.Null(up.Measured);
        Assert.Throws<InvalidOperationException>(() => TelemetryRecording.UpgradeToCurrent(old with { SchemaVersion = "9.9.9" }));
    }
}
