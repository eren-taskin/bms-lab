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
        GroupVoltages_V: [3.7, 3.7]);

    public static ScenarioSummary ScenarioSummary { get; } =
        new("ornek", "Örnek", "Sözleşme testi örneği", 60, 0.01, 0.05);

    public static IReadOnlyDictionary<string, string> Fixtures() => new Dictionary<string, string>
    {
        ["telemetryFrame.json"] = Serialize(TelemetryFrame),
        ["scenarioSummary.json"] = Serialize(ScenarioSummary),
    };

    private static string Serialize<T>(T value) =>
        JsonSerializer.Serialize(value, new JsonSerializerOptions(ContractJson.Options) { WriteIndented = true }) + "\n";
}
