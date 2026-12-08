using System.Globalization;
using System.Text;

namespace Bms.Contracts;

/// <summary>
/// Telemetri kaydinin CSV bicimi. Sayilar kultur bagimsiz, gidis-donus (R) bicimindedir;
/// boylece okunan CSV yazilan kayitla birebir ayni degerleri verir (gereksinim UI-001).
/// Olcum/koruma sutunlari yalniz kayitta bu bilgiler varsa yazilir; okuyucu iki bicimi de tanir.
/// </summary>
public static class TelemetryCsv
{
    private static readonly string[] Fixed = ["seq", "t_s", "source", "pack_voltage_V", "pack_current_A", "pack_soc"];

    private static readonly string[] Extended =
    [
        "meas_t_s", "pack_voltage_meas_V", "adc_v_code", "v_saturated",
        "pack_current_meas_A", "adc_i_code", "i_saturated",
        "protection_enabled", "contactor_closed", "fault", "condition_t_s", "trip_t_s",
    ];

    private static readonly string[] FirmwareColumns =
    [
        "fw_state", "fw_block_seq", "fw_i_min_A", "fw_i_max_A", "fw_i_ripple_rms_A", "fw_soc",
    ];

    private static readonly string[] ThermalColumns =
    [
        "temp_true_max_C", "temp_true_min_C", "temp_hottest_cell",
        "temp_ntc_max_C", "temp_ntc_min_C", "temp_delta_C",
    ];

    public static string Write(TelemetryRecording recording)
    {
        var sb = new StringBuilder();
        var first = recording.Frames.Count > 0 ? recording.Frames[0] : null;
        var groupCount = first?.GroupVoltages_V.Count ?? 0;
        var firstThermal = recording.Frames.FirstOrDefault(f => f.Thermal is not null)?.Thermal;
        var hasThermal = firstThermal is not null;
        var ntcCount = firstThermal?.NtcTemperatures_C.Count ?? 0;
        var cellCount = firstThermal?.CellTemperatures_C.Count ?? 0;
        var firmware = recording.Frames.Any(f => f.Firmware is not null);
        var extended = firmware || hasThermal || recording.Frames.Any(f => f.Measured is not null || f.Protection is not null);

        sb.Append(string.Join(',', Fixed));
        if (extended)
        {
            sb.Append(',').Append(string.Join(',', Extended));
        }

        if (firmware)
        {
            sb.Append(',').Append(string.Join(',', FirmwareColumns));
        }

        if (hasThermal)
        {
            sb.Append(',').Append(string.Join(',', ThermalColumns));
        }

        for (var i = 1; i <= groupCount; i++)
        {
            sb.Append(CultureInfo.InvariantCulture, $",v{i:00}_V");
        }

        for (var i = 1; i <= ntcCount; i++)
        {
            sb.Append(CultureInfo.InvariantCulture, $",ntc{i:00}_C");
        }

        for (var i = 1; i <= cellCount; i++)
        {
            sb.Append(CultureInfo.InvariantCulture, $",t{i:000}_C");
        }

        sb.Append('\n');
        foreach (var f in recording.Frames)
        {
            sb.Append(CultureInfo.InvariantCulture, $"{f.Seq},{f.T_s:R},{f.Source},{f.PackVoltage_V:R},{f.PackCurrent_A:R},{f.PackSoc:R}");
            if (extended)
            {
                var m = f.Measured;
                var p = f.Protection;
                sb.Append(',').Append(m is null ? ",,,,,," : string.Create(
                    CultureInfo.InvariantCulture,
                    $"{m.SampledAt_s:R},{m.PackVoltage_V:R},{m.VoltageCode},{Bit(m.VoltageSaturated)},{m.PackCurrent_A:R},{m.CurrentCode},{Bit(m.CurrentSaturated)}"));
                sb.Append(',').Append(p is null ? ",,,," : string.Create(
                    CultureInfo.InvariantCulture,
                    $"{Bit(p.Enabled)},{Bit(p.ContactorClosed)},{p.Fault},{p.ConditionAt_s:R},{p.TripAt_s:R}"));
            }

            if (firmware)
            {
                var w = f.Firmware;
                sb.Append(',').Append(w is null ? ",,,,," : string.Create(
                    CultureInfo.InvariantCulture,
                    $"{w.State},{w.BlockSeq},{w.CurrentMin_A:R},{w.CurrentMax_A:R},{w.CurrentRippleRms_A:R},{w.Soc:R}"));
            }

            if (hasThermal)
            {
                var th = f.Thermal;
                sb.Append(',').Append(th is null ? ",,,,," : string.Create(
                    CultureInfo.InvariantCulture,
                    $"{th.TrueMax_C:R},{th.TrueMin_C:R},{th.HottestCellIndex},{th.NtcMax_C:R},{th.NtcMin_C:R},{th.MaxDelta_C:R}"));
            }

            foreach (var v in f.GroupVoltages_V)
            {
                sb.Append(CultureInfo.InvariantCulture, $",{v:R}");
            }

            if (hasThermal)
            {
                var th = f.Thermal;
                for (var i = 0; i < ntcCount; i++)
                {
                    sb.Append(th is null ? "," : string.Create(CultureInfo.InvariantCulture, $",{th.NtcTemperatures_C[i]:R}"));
                }

                for (var i = 0; i < cellCount; i++)
                {
                    sb.Append(th is null ? "," : string.Create(CultureInfo.InvariantCulture, $",{th.CellTemperatures_C[i]:R}"));
                }
            }

            sb.Append('\n');
        }

        return sb.ToString();
    }

    /// <summary>
    /// CSV'yi okur. CSV oturum kimligi tasimadigi icin cagiran verir. Baslik, kip ya da sayi
    /// hatasinda satir numarasiyla <see cref="FormatException"/> atar.
    /// </summary>
    public static TelemetryRecording Read(string csv, Guid sessionId)
    {
        var lines = csv.Replace("\r\n", "\n", StringComparison.Ordinal).Split('\n');
        var header = lines[0].Split(',');
        if (header.Length < Fixed.Length || !header.AsSpan(0, Fixed.Length).SequenceEqual(Fixed))
        {
            throw new FormatException($"CSV basligi beklenen bicimde degil: {string.Join(',', Fixed)},...");
        }

        var extended = header.Length >= Fixed.Length + Extended.Length &&
            header.AsSpan(Fixed.Length, Extended.Length).SequenceEqual(Extended);
        var fwStart = Fixed.Length + Extended.Length;
        var hasFirmware = extended && header.Length >= fwStart + FirmwareColumns.Length &&
            header.AsSpan(fwStart, FirmwareColumns.Length).SequenceEqual(FirmwareColumns);
        var thermalStart = Fixed.Length + (extended ? Extended.Length : 0) + (hasFirmware ? FirmwareColumns.Length : 0);
        var hasThermal = extended && header.Length >= thermalStart + ThermalColumns.Length &&
            header.AsSpan(thermalStart, ThermalColumns.Length).SequenceEqual(ThermalColumns);
        var arrayStart = thermalStart + (hasThermal ? ThermalColumns.Length : 0);

        var groupStart = arrayStart;
        var groupCount = 0;
        var ntcStart = arrayStart;
        var ntcCount = 0;
        var cellStart = arrayStart;
        var cellCount = 0;
        if (!hasThermal)
        {
            groupCount = header.Length - groupStart;
        }
        else
        {
            var idx = arrayStart;
            while (idx < header.Length && header[idx].StartsWith('v') && header[idx].EndsWith("_V", StringComparison.Ordinal))
            {
                idx++;
            }

            groupCount = idx - groupStart;
            ntcStart = idx;
            while (idx < header.Length && header[idx].StartsWith("ntc", StringComparison.Ordinal) && header[idx].EndsWith("_C", StringComparison.Ordinal))
            {
                idx++;
            }

            ntcCount = idx - ntcStart;
            cellStart = idx;
            while (idx < header.Length && header[idx].StartsWith('t') && header[idx].EndsWith("_C", StringComparison.Ordinal))
            {
                idx++;
            }

            cellCount = idx - cellStart;
            if (idx != header.Length)
            {
                throw new FormatException($"CSV basliginda beklenmeyen sutun: '{header[idx]}'.");
            }
        }

        TelemetryRecording? recording = null;
        for (var row = 1; row < lines.Length; row++)
        {
            if (lines[row].Length == 0)
            {
                continue;
            }

            var line = row + 1;
            var c = lines[row].Split(',');
            if (c.Length != header.Length)
            {
                throw new FormatException($"Satir {line}: {header.Length} sutun bekleniyordu, {c.Length} var.");
            }

            if (!Enum.TryParse<DataSource>(c[2], ignoreCase: false, out var source) || !Enum.IsDefined(source))
            {
                throw new FormatException($"Satir {line}: bilinmeyen kip '{c[2]}'.");
            }

            var groups = new double[groupCount];
            for (var g = 0; g < groupCount; g++)
            {
                groups[g] = Number(c[groupStart + g], line);
            }

            MeasuredValues? measured = null;
            ProtectionStatus? protection = null;
            if (extended)
            {
                var e = Fixed.Length;
                if (c[e] != string.Empty)
                {
                    measured = new MeasuredValues(
                        Number(c[e], line), Number(c[e + 1], line), Int(c[e + 2], line), Bool(c[e + 3], line),
                        Number(c[e + 4], line), Int(c[e + 5], line), Bool(c[e + 6], line));
                }

                if (c[e + 7] != string.Empty)
                {
                    if (!Enum.TryParse<ProtectionFault>(c[e + 9], ignoreCase: false, out var fault) || !Enum.IsDefined(fault))
                    {
                        throw new FormatException($"Satir {line}: bilinmeyen koruma hatasi '{c[e + 9]}'.");
                    }

                    protection = new ProtectionStatus(
                        Bool(c[e + 7], line), Bool(c[e + 8], line), fault,
                        OptionalNumber(c[e + 10], line), OptionalNumber(c[e + 11], line));
                }
            }

            FirmwareValues? fwValues = null;
            if (hasFirmware && c[fwStart] != string.Empty)
            {
                if (!Enum.TryParse<FirmwareState>(c[fwStart], ignoreCase: false, out var state) || !Enum.IsDefined(state))
                {
                    throw new FormatException($"Satir {line}: bilinmeyen firmware durumu '{c[fwStart]}'.");
                }

                fwValues = new FirmwareValues(
                    state,
                    long.Parse(c[fwStart + 1], NumberStyles.Integer, CultureInfo.InvariantCulture),
                    Number(c[fwStart + 2], line),
                    Number(c[fwStart + 3], line),
                    Number(c[fwStart + 4], line),
                    Number(c[fwStart + 5], line));
            }

            ThermalValues? thermal = null;
            if (hasThermal && c[thermalStart] != string.Empty)
            {
                var ntcTemps = new double[ntcCount];
                for (var k = 0; k < ntcCount; k++)
                {
                    ntcTemps[k] = Number(c[ntcStart + k], line);
                }

                var cellTemps = new double[cellCount];
                for (var k = 0; k < cellCount; k++)
                {
                    cellTemps[k] = Number(c[cellStart + k], line);
                }

                thermal = new ThermalValues(
                    Number(c[thermalStart], line),
                    Number(c[thermalStart + 1], line),
                    Int(c[thermalStart + 2], line),
                    Number(c[thermalStart + 3], line),
                    Number(c[thermalStart + 4], line),
                    Number(c[thermalStart + 5], line),
                    ntcTemps,
                    cellTemps);
            }

            recording ??= new TelemetryRecording(sessionId, source);
            try
            {
                recording.Append(new TelemetryFrame(
                    SchemaInfo.Version,
                    sessionId,
                    source,
                    long.Parse(c[0], NumberStyles.Integer, CultureInfo.InvariantCulture),
                    Number(c[1], line),
                    Number(c[3], line),
                    Number(c[4], line),
                    Number(c[5], line),
                    groups,
                    measured,
                    protection,
                    fwValues,
                    thermal));
            }
            catch (InvalidOperationException ex)
            {
                throw new FormatException($"Satir {line}: {ex.Message}", ex);
            }
        }

        return recording ?? throw new FormatException("CSV'de veri satiri yok.");
    }

    private static string Bit(bool b) => b ? "1" : "0";

    private static bool Bool(string cell, int line) => cell switch
    {
        "1" => true,
        "0" => false,
        _ => throw new FormatException($"Satir {line}: 0/1 bekleniyordu '{cell}'."),
    };

    private static int Int(string cell, int line) =>
        int.TryParse(cell, NumberStyles.Integer, CultureInfo.InvariantCulture, out var v)
            ? v
            : throw new FormatException($"Satir {line}: tam sayi okunamadi '{cell}'.");

    private static double? OptionalNumber(string cell, int line) => cell.Length == 0 ? null : Number(cell, line);

    private static double Number(string cell, int line) =>
        double.TryParse(cell, NumberStyles.Float, CultureInfo.InvariantCulture, out var v) && double.IsFinite(v)
            ? v
            : throw new FormatException($"Satir {line}: sayi okunamadi '{cell}'.");
}
