using Bms.Contracts;
using Bms.Core.Parameters;

namespace Bms.Core.Timing;

/// <summary>
/// Zamanlama laboratuvarinin acilis degerleri. Periyot ve oncelik firmware'in gorev tablosundan
/// (ya da derlenemezse ara rapordan) gelir. WCET ve kilit sureleri OLCULMUS DEGER DEGILDIR:
/// kartta DWT ile olculene kadar kullanilan egitim ornekleridir (ders 06).
/// </summary>
public static class TimingExamples
{
    public const string Note =
        "WCET ve kilit sureleri ornektir, olculmedi. Kartta DWT cevrim sayaciyla olc (ders 06) ve buraya gir.";

    /// <summary>
    /// ADC DMA blok kesmesinin periyodu: 2727 ornek * 330 / 90 MHz = 9 999 us. 90 MHz / 330 laboratuvar
    /// onerisidir (firmware/target/bms_target.c); rapor yalniz ~272,7 kSPS der.
    /// </summary>
    public const double BlockIsrPeriod_us = 2727 * 330 / 90.0;

    private static readonly Dictionary<string, (double Wcet_us, double Lock_us)> Examples = new(StringComparer.Ordinal)
    {
        ["protect"] = (30, 2),
        ["measure"] = (60, 3),
        ["soc"] = (15, 1),
        ["can"] = (5, 0),
        ["balance"] = (5, 0),
    };

    /// <summary>Ara rapordaki gorev kumesi (IP12). Aradaki oncelik sirasi laboratuvar onerisidir.</summary>
    public static IReadOnlyList<FirmwareTask> ReportTasks()
    {
        int Ms(string name) => (int)Math.Round(InterimReport.Parameters.Single(p => p.Name == name).Value * 1000);
        return
        [
            new("protect", Ms(ParameterNames.ProtectionPeriod_s), 5),
            new("measure", Ms(ParameterNames.MeasurementPeriod_s), 4),
            new("soc", Ms(ParameterNames.SocPeriod_s), 3),
            new("can", Ms(ParameterNames.CanPeriod_s), 2),
            new("balance", Ms(ParameterNames.BalancePeriod_s), 1),
        ];
    }

    public static TimingRequest Request(IReadOnlyList<FirmwareTask> tasks)
    {
        var timing = tasks
            .Select(t =>
            {
                var (wcet, lockHold) = Examples.TryGetValue(t.Name, out var e) ? e : (50, 0);
                return new TimingTask(t.Name, t.Period_ms, t.Priority, wcet, lockHold);
            })
            .ToList();

        IReadOnlyList<TimingIsr> isrs =
        [
            // 2727 ornek * ~12 cevrim / 180 MHz ~ 180 us + giris/cikis: tahmin, olculmedi.
            new("dma_adc", BlockIsrPeriod_us, 200, true),
            new("systick", 1000, 2, false),
        ];

        var consumer = timing.Any(t => t.Name == "measure") ? "measure" : timing[0].Name;
        return new TimingRequest(timing, isrs, 1, consumer, 120, 0, 60);
    }
}
