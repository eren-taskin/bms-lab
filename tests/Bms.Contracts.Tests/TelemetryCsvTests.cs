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
