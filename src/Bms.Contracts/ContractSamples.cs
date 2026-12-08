using System.Text.Json;

namespace Bms.Contracts;

/// <summary>
/// Sozlesme testleri icin sabit ornekler. JSON'lari web/src/contracts/fixtures altina
/// yazilir; web tarafi bu dosyalarin uretilen TypeScript tipleriyle eslestigini dogrular.
/// </summary>
public static class ContractSamples
{
    public const string FixtureDirectory = "web/src/contracts/fixtures";

    public static TelemetryFrame TelemetryFrame { get; } = new(
        SchemaInfo.Version,
        new Guid("00000000-0000-0000-0000-000000000001"),
        DataSource.Sim,
        Seq: 7,
        T_s: 0.35,
        PackVoltage_V: 129.5,
        PackCurrent_A: 20,
        PackSoc: 0.65,
        GroupVoltages_V: [3.7, 3.7],
        new MeasuredValues(0.34, 129.47, 1965, false, 20.02, 2384, false),
        new ProtectionStatus(Enabled: true, ContactorClosed: true, ProtectionFault.None, null, null));

    public static BmsSettings BmsSettings { get; } = new(62e3, 4.22, 2.5, 72, 0.01, 0.02, true);

    public static ScenarioSummary ScenarioSummary { get; } =
        new("ornek", "Örnek", "Sözleşme testi örneği", 60, 0.01, 0.05);

    public static RunRecord RunRecord { get; } = new(
        new Guid("00000000-0000-0000-0000-0000000000a1"),
        TelemetryFrame.SessionId,
        DataSource.Sim,
        "ornek",
        "Örnek",
        new DateTimeOffset(2026, 12, 7, 12, 0, 0, TimeSpan.Zero),
        Speed: 5,
        FrameCount: 3,
        LastT_s: 0.1,
        RunEndReason.Completed);

    /// <summary>CSV gidis-donus testi icin uc cercevelik kucuk kayit.</summary>
    public static TelemetryRecording Recording { get; } = BuildRecording();

    public static IReadOnlyDictionary<string, string> Fixtures() => new Dictionary<string, string>
    {
        ["telemetryFrame.json"] = Serialize(TelemetryFrame),
        ["scenarioSummary.json"] = Serialize(ScenarioSummary),
        ["runRecord.json"] = Serialize(RunRecord),
        ["bmsSettings.json"] = Serialize(BmsSettings),
        ["recording.json"] = Serialize(Recording.Frames),
        ["recording.csv"] = TelemetryCsv.Write(Recording),
    };

    private static TelemetryRecording BuildRecording()
    {
        var rec = new TelemetryRecording(TelemetryFrame.SessionId, DataSource.Sim);
        rec.Append(TelemetryFrame with { Seq = 0, T_s = 0, PackCurrent_A = 0, GroupVoltages_V = [3.7, 3.7] });
        rec.Append(TelemetryFrame with { Seq = 1, T_s = 0.05, PackVoltage_V = 129.1, PackCurrent_A = 20, PackSoc = 0.649988, GroupVoltages_V = [3.689, 3.6891] });
        rec.Append(TelemetryFrame with
        {
            Seq = 2,
            T_s = 0.1,
            PackVoltage_V = 129.0999,
            PackCurrent_A = -36.5,
            PackSoc = 0.1 + 0.2,
            GroupVoltages_V = [3.6889, 3.68905],
            Protection = new ProtectionStatus(true, false, ProtectionFault.ChargeOc, 0.09, 0.1),
            Firmware = new FirmwareValues(FirmwareState.Fault, 10, -38.5, -34.5, 1.414, 0.30000000000000004),
            Thermal = new ThermalValues(31.4, 25.1, 1, 29.8, 25.2, 1.6, [29.8, 25.2], [25.1, 31.4]),
        });
        return rec;
    }

    private static string Serialize<T>(T value) =>
        JsonSerializer.Serialize(value, new JsonSerializerOptions(ContractJson.Options) { WriteIndented = true }) + "\n";
}
