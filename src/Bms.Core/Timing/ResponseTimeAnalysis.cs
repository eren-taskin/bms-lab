using Bms.Contracts;

namespace Bms.Core.Timing;

/// <summary>
/// Sabit oncelikli, kesintili (preemptive) zamanlama icin yanit suresi analizi (RTA).
///
///   R_i = C_i + B_i + sum_{j in hp(i)} ceil(R_i / T_j) * C_j + sum_{k in ISR} ceil(R_i / T_k) * C_k
///
/// hp(i): onceligi i'ninkinden buyuk ya da esit diger gorevler (esit oncelikte FreeRTOS sirayla
/// calistirir; esit olani girisim saymak guvenli taraftir). B_i: daha dusuk oncelikli bir gorevin
/// kilidi (oncelik kalitimli tek mutex: en fazla bir kez) ya da kritik bolgesi.
/// Termin periyoda esittir (vTaskDelayUntil ile periyodik gorev).
/// </summary>
public static class ResponseTimeAnalysis
{
    private const int MaxIterations = 100_000;

    public static double Blocking(TimingRequest r, int taskIndex)
    {
        var t = r.Tasks[taskIndex];
        var lower = r.Tasks.Where(o => o.Priority < t.Priority).ToList();
        return lower.Count == 0 ? 0 : Math.Max(lower.Max(o => o.LockHold_us), r.CriticalSection_us);
    }

    /// <summary>Gorevin en kotu yanit suresi (us). Yakinsamazsa ya da 100 periyodu asarsa null.</summary>
    public static double? TaskResponse(TimingRequest r, int taskIndex)
    {
        var t = r.Tasks[taskIndex];
        var b = Blocking(r, taskIndex);
        var hp = r.Tasks.Where((o, j) => j != taskIndex && o.Priority >= t.Priority).ToList();
        var limit = 100.0 * t.Period_ms * 1000.0;

        var response = t.Wcet_us + b;
        for (var k = 0; k < MaxIterations; k++)
        {
            var next = t.Wcet_us + b
                + hp.Sum(o => Ceil(response, o.Period_ms * 1000.0) * o.Wcet_us)
                + r.Isrs.Sum(i => Ceil(response, i.Period_us) * i.Wcet_us);
            if (Math.Abs(next - response) < 1e-9)
            {
                return next;
            }

            if (next > limit)
            {
                return null;
            }

            response = next;
        }

        return null;
    }

    /// <summary>Kesmenin en kotu yanit suresi: kendi suresi, kritik bolge ve daha yuksek oncelikli kesmeler.</summary>
    public static double? IsrResponse(TimingRequest r, int isrIndex)
    {
        var isr = r.Isrs[isrIndex];
        var higher = r.Isrs.Take(isrIndex).ToList();
        var limit = 100.0 * isr.Period_us;

        var response = isr.Wcet_us + r.CriticalSection_us;
        for (var k = 0; k < MaxIterations; k++)
        {
            var next = isr.Wcet_us + r.CriticalSection_us + higher.Sum(h => Ceil(response, h.Period_us) * h.Wcet_us);
            if (Math.Abs(next - response) < 1e-9)
            {
                return next;
            }

            if (next > limit)
            {
                return null;
            }

            response = next;
        }

        return null;
    }

    public static double Utilization(TimingRequest r) =>
        r.Tasks.Sum(t => t.Wcet_us / (t.Period_ms * 1000.0)) + r.Isrs.Sum(i => i.Wcet_us / i.Period_us);

    /// <summary>Liu-Layland RM yeterli kosulu: n (2^(1/n) - 1).</summary>
    public static double LiuLaylandBound(int n) => n <= 0 ? 1 : n * (Math.Pow(2, 1.0 / n) - 1);

    // ceil(x / period) kayan nokta hatasina karsi korumali: tam kat ise tam sayi kalir.
    private static double Ceil(double x, double period) => x <= 0 ? 0 : Math.Ceiling((x / period) - 1e-9);
}
