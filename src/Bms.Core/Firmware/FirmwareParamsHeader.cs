using System.Globalization;
using System.Text;
using Bms.Contracts;
using Bms.Core.Parameters;

namespace Bms.Core.Firmware;

/// <summary>
/// Ara rapordaki parametrelerden firmware/core/bms_params.h uretir. Firmware ve simulasyon
/// ayni degerleri kullanir; header elle degistirilmez (bms_config.h degistirilir).
/// </summary>
public static class FirmwareParamsHeader
{
    public const string OutputPath = "firmware/core/bms_params.h";

    private sealed record Entry(string Macro, string Parameter, double Scale, bool Integer, string Unit);

    private static readonly Entry[] Entries =
    [
        new("SERIES_COUNT", ParameterNames.SeriesCount, 1, true, string.Empty),
        new("PARALLEL_COUNT", ParameterNames.ParallelCount, 1, true, string.Empty),
        new("CELL_CAPACITY_AH", ParameterNames.CellCapacity_Ah, 1, false, "Ah"),
        new("ADC_BITS", ParameterNames.AdcBits, 1, true, string.Empty),
        new("ADC_VREF_V", ParameterNames.AdcReference_V, 1, false, "V"),
        new("ADC_SAMPLE_RATE_HZ", ParameterNames.AdcSampleRate_Hz, 1, false, "Hz"),
        new("ADC_BLOCK_SAMPLES", ParameterNames.AdcBlockSamples, 1, true, string.Empty),
        new("DIVIDER_TOP_OHM", ParameterNames.DividerTop_Ohm, 1, false, "Ohm"),
        new("DIVIDER_BOTTOM_OHM", ParameterNames.DividerBottom_Ohm, 1, false, "Ohm"),
        new("ISOAMP_INPUT_MAX_V", ParameterNames.IsoAmpInputMax_V, 1, false, "V"),
        new("SHUNT_OHM", ParameterNames.Shunt_Ohm, 1, false, "Ohm"),
        new("CURRENT_AMP_GAIN", ParameterNames.CurrentAmpGain, 1, false, string.Empty),
        new("CURRENT_OFFSET_V", ParameterNames.CurrentOffset_V, 1, false, "V"),
        new("CELL_OV_TRIP_V", ParameterNames.CellOvTrip_V, 1, false, "V"),
        new("CELL_UV_TRIP_V", ParameterNames.CellUvTrip_V, 1, false, "V"),
        new("CHARGE_CURRENT_MAX_A", ParameterNames.ChargeCurrentMax_A, 1, false, "A"),
        new("MEASUREMENT_PERIOD_MS", ParameterNames.MeasurementPeriod_s, 1000, true, "ms"),
        new("PROTECTION_PERIOD_MS", ParameterNames.ProtectionPeriod_s, 1000, true, "ms"),
        new("SOC_PERIOD_MS", ParameterNames.SocPeriod_s, 1000, true, "ms"),
        new("CAN_PERIOD_MS", ParameterNames.CanPeriod_s, 1000, true, "ms"),
        new("BALANCE_PERIOD_MS", ParameterNames.BalancePeriod_s, 1000, true, "ms"),
        new("FAULT_TO_SAFE_MAX_MS", ParameterNames.FaultToSafeMax_s, 1000, true, "ms"),
        new("CHARGE_TEMP_MIN_C", ParameterNames.ChargeTempMin_C, 1, false, "C"),
        new("CHARGE_TEMP_MAX_C", ParameterNames.ChargeTempMax_C, 1, false, "C"),
        new("DISCHARGE_TEMP_MAX_C", ParameterNames.DischargeTempMax_C, 1, false, "C"),
        new("MODULE_COUNT", ParameterNames.ModuleCount, 1, true, string.Empty),
        new("NTC_PER_MODULE_MIN", ParameterNames.NtcPerModuleMin, 1, true, string.Empty),
    ];

    public static string Generate() => Generate(new ParameterSet(InterimReport.Parameters));

    public static string Generate(ParameterSet parameters)
    {
        var sb = new StringBuilder();
        sb.Append("/*\n");
        sb.Append(" * bms_params.h - Bms.Core'daki ara rapor parametrelerinden URETILIR; elle degistirme.\n");
        sb.Append(" * Yeniden uretmek icin: dotnet run --project tools/Bms.ContractGen\n");
        sb.Append(" * Bir degeri denemek icin bms_config.h'yi degistir.\n");
        sb.Append(" */\n");
        sb.Append("#ifndef BMS_PARAMS_H\n#define BMS_PARAMS_H\n\n");
        foreach (var e in Entries)
        {
            var p = parameters[e.Parameter];
            var value = p.Value * e.Scale;
            var literal = e.Integer
                ? Math.Round(value).ToString("0", CultureInfo.InvariantCulture)
                : Float(value);
            var unit = e.Unit.Length > 0 ? $" [{e.Unit}]" : string.Empty;
            sb.Append(CultureInfo.InvariantCulture, $"/* {p.SourceRef}{unit} */\n");
            sb.Append(CultureInfo.InvariantCulture, $"#define BMS_REPORT_{e.Macro} {literal}\n");
        }

        sb.Append("\n#endif\n");
        return sb.ToString();
    }

    private static string Float(double v)
    {
        var s = v.ToString("R", CultureInfo.InvariantCulture);
        if (!s.Contains('.', StringComparison.Ordinal) && !s.Contains('E', StringComparison.Ordinal))
        {
            s += ".0";
        }

        return s + "f";
    }
}
