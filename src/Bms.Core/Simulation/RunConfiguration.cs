using System.Text.Encodings.Web;
using System.Text.Json;
using Bms.Contracts;
using Bms.Core.Parameters;

namespace Bms.Core.Simulation;

/// <summary>
/// Bir kosuda gecerli olan her seyin JSON belgesi: kaynak etiketli parametreler, OCV tablosu
/// olcum zinciri ozeti, BMS ayarlari
/// ve senaryo. Disa aktarilan "parametreler JSON" dosyasi budur (gereksinim UI-001).
/// </summary>
public static class RunConfiguration
{
    public const string ModelDescription = "35 seri grup, Rint + Coulomb SOC";

    private static readonly JsonSerializerOptions Options = new(ContractJson.Options)
    {
        WriteIndented = true,

        // Dosya insan tarafindan okunur; Turkce karakterler ve + kacislanmaz. HTML'e gomulmez.
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    public static string ToJson(BmsConfiguration config, OcvCurve ocv, ScenarioPreset preset, object? controller = null)
    {
        var s = preset.Scenario;
        var document = new
        {
            SchemaVersion = SchemaInfo.Version,
            Model = ModelDescription,
            BmsSettings = config.Settings,
            Controller = controller ?? new { Kind = ControllerKind.Reference },
            MeasurementChain = config.Chain.Summary(),
            Parameters = config.Pack.Parameters.All.OrderBy(p => p.Name, StringComparer.Ordinal),
            OcvCurve = new { ocv.Soc, ocv.Voltage_V, ocv.Provenance, ocv.SourceRef },
            Scenario = new
            {
                preset.Id,
                preset.Name,
                s.Dt_s,
                s.OutputEvery,
                s.InitialSoc,
                s.Seed,
                Segments = s.Profile.Segments,
            },
        };
        return JsonSerializer.Serialize(document, Options);
    }
}
