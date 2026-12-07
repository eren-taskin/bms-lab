using System.Globalization;
using System.Text;
using Bms.Contracts;

namespace Bms.Core.Simulation;

/// <summary>Telemetri kaydini CSV'ye yazar. Sayilar kultur bagimsiz, gidis-donus (R) bicimindedir.</summary>
public static class TelemetryCsv
{
    public static string Write(TelemetryRecording recording)
    {
        var sb = new StringBuilder();
        var groupCount = recording.Frames.Count > 0 ? recording.Frames[0].GroupVoltages_V.Count : 0;
        sb.Append("seq,t_s,source,pack_voltage_V,pack_current_A,pack_soc");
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
}
