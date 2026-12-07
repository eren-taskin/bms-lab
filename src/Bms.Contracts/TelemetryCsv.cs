using System.Globalization;
using System.Text;

namespace Bms.Contracts;

/// <summary>
/// Telemetri kaydinin CSV bicimi. Sayilar kultur bagimsiz, gidis-donus (R) bicimindedir;
/// boylece okunan CSV yazilan kayitla birebir ayni degerleri verir (gereksinim UI-001).
/// </summary>
public static class TelemetryCsv
{
    private const string FixedHeader = "seq,t_s,source,pack_voltage_V,pack_current_A,pack_soc";
    private const int FixedColumns = 6;

    public static string Write(TelemetryRecording recording)
    {
        var sb = new StringBuilder();
        var groupCount = recording.Frames.Count > 0 ? recording.Frames[0].GroupVoltages_V.Count : 0;
        sb.Append(FixedHeader);
        for (var i = 1; i <= groupCount; i++)
        {
            sb.Append(CultureInfo.InvariantCulture, $",v{i:00}_V");
        }

        sb.Append('\n');
        foreach (var f in recording.Frames)
        {
            sb.Append(CultureInfo.InvariantCulture, $"{f.Seq},{f.T_s:R},{f.Source},{f.PackVoltage_V:R},{f.PackCurrent_A:R},{f.PackSoc:R}");
            foreach (var v in f.GroupVoltages_V)
            {
                sb.Append(CultureInfo.InvariantCulture, $",{v:R}");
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
        if (header.Length < FixedColumns || string.Join(',', header[..FixedColumns]) != FixedHeader)
        {
            throw new FormatException($"CSV basligi beklenen bicimde degil: {FixedHeader},vNN_V...");
        }

        var groupCount = header.Length - FixedColumns;
        TelemetryRecording? recording = null;
        for (var row = 1; row < lines.Length; row++)
        {
            if (lines[row].Length == 0)
            {
                continue;
            }

            var cells = lines[row].Split(',');
            if (cells.Length != header.Length)
            {
                throw new FormatException($"Satir {row + 1}: {header.Length} sutun bekleniyordu, {cells.Length} var.");
            }

            if (!Enum.TryParse<DataSource>(cells[2], ignoreCase: false, out var source) || !Enum.IsDefined(source))
            {
                throw new FormatException($"Satir {row + 1}: bilinmeyen kip '{cells[2]}'.");
            }

            var groups = new double[groupCount];
            for (var g = 0; g < groupCount; g++)
            {
                groups[g] = Number(cells[FixedColumns + g], row);
            }

            recording ??= new TelemetryRecording(sessionId, source);
            try
            {
                recording.Append(new TelemetryFrame(
                    SchemaInfo.Version,
                    sessionId,
                    source,
                    long.Parse(cells[0], NumberStyles.Integer, CultureInfo.InvariantCulture),
                    Number(cells[1], row),
                    Number(cells[3], row),
                    Number(cells[4], row),
                    Number(cells[5], row),
                    groups));
            }
            catch (InvalidOperationException ex)
            {
                throw new FormatException($"Satir {row + 1}: {ex.Message}", ex);
            }
        }

        return recording ?? throw new FormatException("CSV'de veri satiri yok.");
    }

    private static double Number(string cell, int row) =>
        double.TryParse(cell, NumberStyles.Float, CultureInfo.InvariantCulture, out var v) && double.IsFinite(v)
            ? v
            : throw new FormatException($"Satir {row + 1}: sayi okunamadi '{cell}'.");
}
