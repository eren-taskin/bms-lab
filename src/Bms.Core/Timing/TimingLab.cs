using Bms.Contracts;

namespace Bms.Core.Timing;

/// <summary>Zamanlama laboratuvari: istegi dogrular, analiz (RTA) ve simulasyonu birlestirir.</summary>
public static class TimingLab
{
    /// <summary>Ara rapordaki islemci kullanim hedefi (Tablo 2 / IP12): en fazla %70.</summary>
    public const double UtilizationTarget = 0.70;

    public const double MaxSimDuration_s = 300;
    public const double MaxWindow_ms = 500;

    public static TimingResult Run(TimingRequest r)
    {
        Validate(r);

        var sim = ScheduleSimulator.Run(r);
        var simByName = sim.Entities.ToDictionary(e => (e.Name, e.IsIsr));

        var tasks = r.Tasks.Select((t, i) =>
        {
            var response = ResponseTimeAnalysis.TaskResponse(r, i);
            var s = simByName[(t.Name, false)];
            return new TimingTaskResult(
                t.Name,
                t.Priority,
                t.Period_ms,
                t.Wcet_us,
                ResponseTimeAnalysis.Blocking(r, i),
                response,
                response is { } v && v <= t.Period_ms * 1000.0,
                s.MaxResponse_ns / 1000.0,
                s.Jobs,
                s.Misses);
        }).ToList();

        var isrs = r.Isrs.Select((isr, i) =>
        {
            var response = ResponseTimeAnalysis.IsrResponse(r, i);
            var s = simByName[(isr.Name, true)];
            return new TimingIsrResult(isr.Name, isr.Period_us, isr.Wcet_us, response, response is { } v && v <= isr.Period_us, s.MaxResponse_ns / 1000.0);
        }).ToList();

        return new TimingResult(
            ResponseTimeAnalysis.Utilization(r),
            UtilizationTarget,
            ResponseTimeAnalysis.LiuLaylandBound(r.Tasks.Count),
            tasks,
            isrs,
            sim.Segments,
            sim.Marks,
            r.SimDuration_s,
            sim.BlocksPublished,
            sim.BlocksOverwritten,
            sim.FirstOverwrite_ns / 1e6,
            OverwriteInterval_s(r));
    }

    /// <summary>
    /// Blok periyodu tuketici gorevin periyodundan kisaysa, iki blok ayni gorev periyoduna dusme
    /// araligi: Tg * Tb / (Tg - Tb). Rapor degerleriyle 10 ms ve 9,999 ms -> 99,99 s.
    /// </summary>
    public static double? OverwriteInterval_s(TimingRequest r)
    {
        var consumer = r.Tasks.FirstOrDefault(t => t.Name == r.BlockConsumer);
        var block = r.Isrs.FirstOrDefault(i => i.PublishesBlock);
        if (consumer is null || block is null)
        {
            return null;
        }

        var tg = consumer.Period_ms / 1000.0;
        var tb = block.Period_us / 1e6;
        return tb < tg ? tg * tb / (tg - tb) : null;
    }

    public static void Validate(TimingRequest r)
    {
        if (r.Tasks.Count is 0 or > 16)
        {
            throw new ArgumentException("1 ile 16 arasinda gorev olmali.");
        }

        if (r.Isrs.Count > 8)
        {
            throw new ArgumentException("En fazla 8 kesme.");
        }

        var names = r.Tasks.Select(t => t.Name).Concat(r.Isrs.Select(i => i.Name)).ToList();
        if (names.Any(string.IsNullOrWhiteSpace) || names.Distinct(StringComparer.Ordinal).Count() != names.Count)
        {
            throw new ArgumentException("Gorev ve kesme adlari bos olmamali ve tekrarlanmamali.");
        }

        foreach (var t in r.Tasks)
        {
            Check(t.Period_ms is >= 1 and <= 10_000, $"{t.Name}: periyot 1 ile 10000 ms arasinda olmali.");
            Check(t.Priority is >= 0 and <= 31, $"{t.Name}: oncelik 0 ile 31 arasinda olmali.");
            Check(Finite(t.Wcet_us) && t.Wcet_us >= 0 && t.Wcet_us <= t.Period_ms * 1000.0, $"{t.Name}: WCET 0 ile periyot arasinda olmali.");
            Check(Finite(t.LockHold_us) && t.LockHold_us >= 0 && t.LockHold_us <= t.Wcet_us, $"{t.Name}: kilit suresi 0 ile WCET arasinda olmali.");
        }

        foreach (var i in r.Isrs)
        {
            Check(Finite(i.Period_us) && i.Period_us >= 10 && i.Period_us <= 10_000_000, $"{i.Name}: periyot 10 us ile 10 s arasinda olmali.");
            Check(Finite(i.Wcet_us) && i.Wcet_us >= 0 && i.Wcet_us < i.Period_us, $"{i.Name}: sure 0 ile periyot arasinda olmali.");
        }

        Check(r.Isrs.Count(i => i.PublishesBlock) <= 1, "Yalniz bir kesme ADC blogu yayinlayabilir.");
        Check(r.BlockConsumer.Length == 0 || r.Tasks.Any(t => t.Name == r.BlockConsumer), $"Blok tuketici gorev bulunamadi: {r.BlockConsumer}");
        Check(Finite(r.CriticalSection_us) && r.CriticalSection_us >= 0 && r.CriticalSection_us <= 10_000, "Kritik bolge 0 ile 10000 us arasinda olmali.");
        Check(Finite(r.SimDuration_s) && r.SimDuration_s > 0 && r.SimDuration_s <= MaxSimDuration_s, $"Simulasyon suresi 0 ile {MaxSimDuration_s} s arasinda olmali.");
        Check(Finite(r.WindowLength_ms) && r.WindowLength_ms >= 1 && r.WindowLength_ms <= MaxWindow_ms, $"Pencere 1 ile {MaxWindow_ms} ms arasinda olmali.");
        Check(Finite(r.WindowStart_ms) && r.WindowStart_ms >= 0 && r.WindowStart_ms < r.SimDuration_s * 1000, "Pencere baslangici simulasyon suresi icinde olmali.");
    }

    private static bool Finite(double v) => double.IsFinite(v);

    private static void Check(bool ok, string message)
    {
        if (!ok)
        {
            throw new ArgumentException(message);
        }
    }
}
