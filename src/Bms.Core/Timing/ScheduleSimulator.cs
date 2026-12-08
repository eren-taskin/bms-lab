using Bms.Contracts;

namespace Bms.Core.Timing;

/// <summary>
/// Sabit oncelikli kesintili zamanlayicinin olay tabanli simulasyonu (nanosaniye tam sayi zaman).
///
/// - Gorevler 0 anindan itibaren k*T'de hazir olur (vTaskDelayUntil). Bir is gec biterse sonraki is
///   kendi zamaninda hazir olur ama oncekinin bitmesini bekler; terminden gec biten is kacirmadir.
/// - Kesmeler tum gorevlerden yuksek onceliklidir; listedeki sira kesme onceligidir. Ilk tetik bir
///   periyot sonra gelir (ilk ADC blogu bir blok suresi sonunda biter).
/// - ADC blok kesmesi her bitisinde bir blok yayinlar; tuketici gorev isinin basinda son blogu alir.
///   Alinmamis blogun uzerine yenisi yazilirsa "kacirilan blok" sayilir.
/// - Kilit ve kritik bolge bloklamasi simule edilmez (yerleri WCET icinde bilinmiyor); analiz (RTA) icerir.
/// </summary>
public sealed class ScheduleSimulator
{
    public const int MaxSegments = 20_000;
    public const int MaxMarks = 5_000;

    private sealed class Entity(string name, long period, long wcet, int rank, bool isIsr, bool publishes, bool consumer, long firstRelease)
    {
        public string Name { get; } = name;
        public long Period { get; } = period;
        public long Wcet { get; } = wcet;
        public int Rank { get; } = rank;            // buyuk = yuksek oncelik
        public bool IsIsr { get; } = isIsr;
        public bool Publishes { get; } = publishes;
        public bool Consumer { get; } = consumer;
        public long NextRelease { get; set; } = firstRelease;
        public Queue<Job> Pending { get; } = new();
        public long MaxResponse { get; set; }
        public int Jobs { get; set; }
        public int Misses { get; set; }
    }

    private sealed class Job(long release, long remaining)
    {
        public long Release { get; } = release;
        public long Remaining { get; set; } = remaining;
        public bool Started { get; set; }
    }

    public sealed record Output(
        IReadOnlyList<(string Name, long MaxResponse_ns, int Jobs, int Misses, bool IsIsr)> Entities,
        IReadOnlyList<ScheduleSegment> Segments,
        IReadOnlyList<ScheduleMark> Marks,
        int BlocksPublished,
        int BlocksOverwritten,
        long? FirstOverwrite_ns);

    public static Output Run(TimingRequest r)
    {
        var entities = new List<Entity>();
        for (var i = 0; i < r.Isrs.Count; i++)
        {
            var isr = r.Isrs[i];
            var period = Ns(isr.Period_us);
            entities.Add(new Entity(isr.Name, period, Ns(isr.Wcet_us), 1_000_000 - i, true, isr.PublishesBlock, false, period));
        }

        foreach (var task in r.Tasks)
        {
            entities.Add(new Entity(task.Name, task.Period_ms * 1_000_000L, Ns(task.Wcet_us), task.Priority, false, false, task.Name == r.BlockConsumer, 0));
        }

        var end = (long)Math.Round(r.SimDuration_s * 1e9);
        var w0 = (long)Math.Round(r.WindowStart_ms * 1e6);
        var w1 = w0 + (long)Math.Round(r.WindowLength_ms * 1e6);
        var segments = new List<ScheduleSegment>();
        var marks = new List<ScheduleMark>();
        var published = 0;
        var overwritten = 0;
        var untaken = false;
        long? firstOverwrite = null;
        Entity? lastRun = null;
        long lastEnd = -1;

        void Mark(string name, long at, ScheduleMarkKind kind)
        {
            if (at >= w0 && at <= w1 && marks.Count < MaxMarks)
            {
                marks.Add(new ScheduleMark(name, at / 1000.0, kind));
            }
        }

        void Segment(Entity e, long from, long to)
        {
            var a = Math.Max(from, w0);
            var b = Math.Min(to, w1);
            if (b <= a)
            {
                return;
            }

            if (ReferenceEquals(lastRun, e) && lastEnd == a && segments.Count > 0)
            {
                segments[^1] = segments[^1] with { End_us = b / 1000.0 };
            }
            else if (segments.Count < MaxSegments)
            {
                segments.Add(new ScheduleSegment(e.Name, a / 1000.0, b / 1000.0));
            }

            lastRun = e;
            lastEnd = b;
        }

        var t = 0L;
        while (t < end)
        {
            foreach (var e in entities)
            {
                while (e.NextRelease <= t)
                {
                    e.Pending.Enqueue(new Job(e.NextRelease, e.Wcet));
                    if (!e.IsIsr)
                    {
                        Mark(e.Name, e.NextRelease, ScheduleMarkKind.Release);
                    }

                    e.NextRelease += e.Period;
                }
            }

            var next = Math.Min(end, entities.Min(e => e.NextRelease));
            var run = entities
                .Where(e => e.Pending.Count > 0)
                .OrderByDescending(e => e.Rank)
                .ThenBy(e => e.Pending.Peek().Release)
                .FirstOrDefault();
            if (run is null)
            {
                t = next;
                continue;
            }

            var job = run.Pending.Peek();
            if (!job.Started)
            {
                job.Started = true;
                if (run.Consumer && untaken)
                {
                    untaken = false;
                    Mark(run.Name, t, ScheduleMarkKind.BlockTaken);
                }
            }

            var dt = Math.Min(job.Remaining, next - t);
            Segment(run, t, t + dt);
            job.Remaining -= dt;
            t += dt;
            if (job.Remaining > 0)
            {
                continue;
            }

            run.Pending.Dequeue();
            run.Jobs++;
            run.MaxResponse = Math.Max(run.MaxResponse, t - job.Release);
            if (t > job.Release + run.Period)
            {
                run.Misses++;
                Mark(run.Name, t, ScheduleMarkKind.DeadlineMiss);
            }

            if (run.Publishes)
            {
                published++;
                if (untaken)
                {
                    overwritten++;
                    firstOverwrite ??= t;
                    Mark(run.Name, t, ScheduleMarkKind.BlockOverwritten);
                }
                else
                {
                    Mark(run.Name, t, ScheduleMarkKind.BlockPublished);
                }

                untaken = true;
            }
        }

        return new Output(
            entities.Select(e => (e.Name, e.MaxResponse, e.Jobs, e.Misses, e.IsIsr)).ToList(),
            segments,
            marks,
            published,
            overwritten,
            firstOverwrite);
    }

    private static long Ns(double us) => (long)Math.Round(us * 1000.0);
}
