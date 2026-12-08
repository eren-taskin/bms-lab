using Bms.Contracts;
using Bms.Core.Timing;

namespace Bms.Core.Tests;

public class TimingTests
{
    private static TimingRequest Req(IReadOnlyList<TimingTask> tasks, IReadOnlyList<TimingIsr>? isrs = null, double cs = 0, double sim_s = 0.06) =>
        new(tasks, isrs ?? [], cs, string.Empty, sim_s, 0, 60);

    [Fact]
    [Trait("Req", "EMB-002")]
    public void Rta_ClassicExample_MatchesHandCalculation_AndCriticalInstantSimulation()
    {
        var r = Req([new("a", 4, 3, 1000, 0), new("b", 6, 2, 2000, 0), new("c", 10, 1, 3000, 0)]);

        var res = TimingLab.Run(r);

        Assert.Equal([1000.0, 3000.0, 10000.0], res.Tasks.Select(t => t.Response_us!.Value));
        Assert.All(res.Tasks, t => Assert.True(t.Schedulable));
        // Hepsi 0 aninda hazir: kritik an. Simulasyondaki en kotu yanit analizle ayni olmali.
        Assert.Equal([1000.0, 3000.0, 10000.0], res.Tasks.Select(t => t.SimMaxResponse_us));
        Assert.Equal(0.25 + (2.0 / 6) + 0.3, res.Utilization, 9);
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public void Blocking_ComesFromLowerPriorityLockOrCriticalSection()
    {
        var r = Req([new("hi", 10, 2, 100, 5), new("lo", 100, 1, 1000, 300)], cs: 1, sim_s: 0.1);

        Assert.Equal(300, ResponseTimeAnalysis.Blocking(r, 0));
        Assert.Equal(0, ResponseTimeAnalysis.Blocking(r, 1));
        Assert.Equal(400, ResponseTimeAnalysis.TaskResponse(r, 0));
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public void Isr_InterferesWithEveryTask()
    {
        var r = Req([new("t", 10, 1, 1000, 0)], [new("isr", 1000, 100, false)], sim_s: 0.1);

        Assert.Equal(1200, ResponseTimeAnalysis.TaskResponse(r, 0));
        Assert.Equal(100, ResponseTimeAnalysis.IsrResponse(r, 0));
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public void Overload_IsNotSchedulable_AndSimulationMissesDeadlines()
    {
        var res = TimingLab.Run(Req([new("a", 10, 2, 6000, 0), new("b", 20, 1, 9000, 0)], sim_s: 0.2));

        Assert.True(res.Utilization > 1);
        Assert.False(res.Tasks[1].Schedulable);
        Assert.True(res.Tasks[1].SimDeadlineMisses > 0);
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public void ReportTaskSet_WithExampleWcet_FitsTheTarget()
    {
        var r = TimingExamples.Request(TimingExamples.ReportTasks());

        var res = TimingLab.Run(r);

        Assert.Equal(["protect", "measure", "soc", "can", "balance"], res.Tasks.Select(t => t.Name));
        Assert.Equal([20, 10, 100, 100, 1000], res.Tasks.Select(t => t.Period_ms));
        Assert.All(res.Tasks, t => Assert.True(t.Schedulable));
        Assert.True(res.Utilization < TimingLab.UtilizationTarget);
        Assert.Equal(0.7435, res.LiuLaylandBound, 4);
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public void BlockDrift_LosesOneBlockAboutEvery100Seconds()
    {
        // Blok 9,999 ms, olcum gorevi 10 ms: blok her periyotta 1 us one kayar ve ~99,99 s'de bir
        // olcum gorevinin baslangicini gecer. Olcum her 20 ms'de korumadan sonra (30 us gec) basladigi
        // icin baslangic 30 us titrer; blok bu bandi 30 periyotta gecer ve her iki periyotta bir
        // blok kaybolur: tek bir patlamada 15 blok.
        var res = TimingLab.Run(TimingExamples.Request(TimingExamples.ReportTasks()));

        Assert.Equal(99.99, res.OverwriteInterval_s!.Value, 6);
        Assert.Equal(12001, res.BlocksPublished);
        Assert.Equal(15, res.BlocksOverwritten);
        Assert.InRange(res.FirstOverwrite_ms!.Value, 90_000, 100_000);
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public void RateMonotonicOrder_EliminatesMeasureStartJitter_AndReducesBlockDropBurst()
    {
        // RM sirasi: olcum (10 ms) en ustte (5), koruma (20 ms) altinda (4).
        // Olcum gorevi koruma tarafindan geciktirilmedigi icin baslangic titresimi kalkar;
        // ~100 s'lik kayma patlama degil tek blok kaybina donusur.
        var rmTasks = TimingExamples.ReportTasks()
            .Select(t => t.Name switch
            {
                "measure" => t with { Priority = 5 },
                "protect" => t with { Priority = 4 },
                _ => t,
            })
            .ToList();
        var res = TimingLab.Run(TimingExamples.Request(rmTasks));

        Assert.Equal(1, res.BlocksOverwritten);
        Assert.True(res.Tasks.Single(t => t.Name == "measure").Response_us < 270);
    }

    [Fact]
    [Trait("Req", "EMB-002")]
    public void Segments_StayInsideWindow_AndDoNotOverlap()
    {
        var r = TimingExamples.Request(TimingExamples.ReportTasks()) with { SimDuration_s = 1, WindowStart_ms = 15, WindowLength_ms = 30 };

        var res = TimingLab.Run(r);

        Assert.NotEmpty(res.Segments);
        Assert.All(res.Segments, s => Assert.True(s.Start_us >= 15_000 && s.End_us <= 45_000 && s.End_us > s.Start_us));
        Assert.All(res.Segments.Zip(res.Segments.Skip(1)), p => Assert.True(p.Second.Start_us >= p.First.End_us));
    }

    [Theory]
    [Trait("Req", "EMB-002")]
    [InlineData(0, 30)]
    [InlineData(10, -1)]
    [InlineData(10, 20000)]
    public void Validate_RejectsBadTasks(int period_ms, double wcet_us)
    {
        var r = Req([new("x", period_ms, 1, wcet_us, 0)]);

        Assert.Throws<ArgumentException>(() => TimingLab.Validate(r));
    }
}
