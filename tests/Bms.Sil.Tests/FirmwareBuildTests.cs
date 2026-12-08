using Bms.Core.Firmware;

namespace Bms.Sil.Tests;

public sealed class FirmwareBuildTests : IDisposable
{
    private readonly FirmwareCopy fw = new();

    public void Dispose() => fw.Dispose();

    [Fact]
    [Trait("Req", "EMB-004")]
    public void ParamsHeader_IsGeneratedFromReport()
    {
        var committed = File.ReadAllText(Path.Combine(FirmwareCopy.RepoRoot(), FirmwareParamsHeader.OutputPath));

        Assert.Equal(FirmwareParamsHeader.Generate(), committed);
        Assert.Contains("#define BMS_REPORT_CELL_OV_TRIP_V 4.22f", committed, StringComparison.Ordinal);
        Assert.Contains("#define BMS_REPORT_ADC_BLOCK_SAMPLES 2727", committed, StringComparison.Ordinal);
        Assert.Contains("#define BMS_REPORT_PROTECTION_PERIOD_MS 20", committed, StringComparison.Ordinal);
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public void ShippedFirmware_BuildsWithoutWarnings()
    {
        var build = fw.Builder.Build();

        Assert.True(build.Result.Ok, build.Result.Output);
        Assert.Empty(build.Result.Diagnostics);
        Assert.True(File.Exists(build.ExecutablePath));
    }

    [Fact]
    [Trait("Req", "EMB-005")]
    public void CompileError_IsReportedWithFileAndLine()
    {
        fw.Replace("core/bms_protect.c", "s_state = BMS_STATE_READY;", "s_state = BMS_STATE_READY");

        var build = fw.Builder.Build();

        Assert.False(build.Result.Ok);
        var error = Assert.Single(build.Result.Diagnostics, d => d.Severity == "error");
        Assert.Equal("core/bms_protect.c", error.File);
        Assert.True(error.Line > 40);
    }

    [Theory]
    [Trait("Req", "EMB-005")]
    [InlineData("core/bms_adc.c:42:17: error: expected ';' before 'b'", "core/bms_adc.c", 42, 17, "error")]
    [InlineData("core/bms_app.c:9:5: warning: unused variable 'x' [-Wunused-variable]", "core/bms_app.c", 9, 5, "warning")]
    [InlineData("core/bms_config.h:3:10: fatal error: 'nope.h' file not found", "core/bms_config.h", 3, 10, "error")]
    public void Diagnostics_ParseGccAndClang(string line, string file, int ln, int col, string severity)
    {
        var d = Assert.Single(FirmwareBuilder.ParseDiagnostics("In file included from x\n" + line + "\n   42 | foo\n"));

        Assert.Equal((file, ln, col, severity), (d.File, d.Line, d.Column, d.Severity));
    }

    [Theory]
    [InlineData("sil/sil_main.c")]
    [InlineData("core/bms_params.h")]
    public void ReadOnlyFiles_CannotBeWritten(string path)
    {
        Assert.Throws<UnauthorizedAccessException>(() => fw.Workspace.Write(path, "x"));
    }

    [Theory]
    [InlineData("../BmsLab.sln")]
    [InlineData("core/../../x.c")]
    [InlineData("/etc/passwd")]
    [InlineData("core/sub/x.c")]
    [InlineData("core/notes.txt")]
    public void PathsOutsideFirmware_AreRejected(string path)
    {
        Assert.Throws<UnauthorizedAccessException>(() => fw.Workspace.Read(path));
        Assert.Throws<UnauthorizedAccessException>(() => fw.Workspace.Write(path, "x"));
    }

    [Fact]
    public void List_MarksRoles()
    {
        var files = fw.Workspace.List();

        Assert.Contains(files, f => f.Path == "core/bms_adc.c" && !f.ReadOnly);
        Assert.Contains(files, f => f.Path == "sil/sil_main.c" && f.ReadOnly);
        Assert.Contains(files, f => f.Path == "core/bms_params.h" && f.ReadOnly);
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public void TaskReader_ReadsTasksFromFirmware_AndReportsBuildError()
    {
        var ok = FirmwareTaskReader.Read(fw.Builder);

        Assert.Null(ok.Error);
        Assert.NotNull(ok.Tasks);
        Assert.Equal(["protect", "measure", "soc", "can", "balance"], ok.Tasks.Select(t => t.Name));
        Assert.Equal([5, 4, 3, 2, 1], ok.Tasks.Select(t => t.Priority));

        fw.Replace("core/bms_tasks.c", "BMS_PROTECT_PERIOD_MS, 5", "BMS_PROTECT_PERIOD_MS, 4");
        fw.Replace("core/bms_tasks.c", "BMS_MEASURE_PERIOD_MS, 4", "BMS_MEASURE_PERIOD_MS, 5");
        var swapped = FirmwareTaskReader.Read(fw.Builder);

        Assert.Null(swapped.Error);
        Assert.Equal(["measure", "protect", "soc", "can", "balance"], swapped.Tasks!.Select(t => t.Name));
        Assert.Equal([5, 4, 3, 2, 1], swapped.Tasks!.Select(t => t.Priority));

        fw.Replace("core/bms_tasks.c", "bms_task_count =", "bms_task_count");
        var broken = FirmwareTaskReader.Read(fw.Builder);

        Assert.Null(broken.Tasks);
        Assert.NotNull(broken.Error);
        Assert.Contains("core/bms_tasks.c", broken.Error, StringComparison.Ordinal);
    }
}
