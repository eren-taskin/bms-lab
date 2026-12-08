using Bms.Contracts;
using Bms.Storage;
using Microsoft.Data.Sqlite;

namespace Bms.Storage.Tests;

public sealed class RunJournalTests : IDisposable
{
    private readonly string dir = Path.Combine(Path.GetTempPath(), "bms-journal-" + Guid.NewGuid().ToString("N"));

    private string DbPath => Path.Combine(dir, "sub", "journal.db");

    public void Dispose()
    {
        SqliteConnection.ClearAllPools();
        if (Directory.Exists(dir))
        {
            Directory.Delete(dir, recursive: true);
        }
    }

    private static RunRecord Run(Guid id, DateTimeOffset started, TelemetryRecording rec) => new(
        id,
        rec.SessionId,
        rec.Source,
        "ornek",
        "Örnek",
        started,
        5,
        rec.Frames.Count,
        rec.Frames[^1].T_s,
        RunEndReason.Completed);

    [Fact]
    [Trait("Req", "UI-002")]
    public void RunsAndNotes_SurviveReopen()
    {
        var rec = ContractSamples.Recording;
        var id = Guid.NewGuid();
        var started = new DateTimeOffset(2026, 12, 7, 10, 0, 0, TimeSpan.FromHours(3));

        var first = new RunJournal(DbPath);
        first.SaveRun(Run(id, started, rec), rec, "[{\"name\":\"x\"}]");
        first.AddNote(id, "  R0 egitim varsayimi, olcumle degistirilecek.  ", started.AddMinutes(1));
        SqliteConnection.ClearAllPools();

        var reopened = new RunJournal(DbPath);
        var run = Assert.Single(reopened.ListRuns());
        Assert.Equal(Run(id, started, rec), run);
        Assert.Equal(rec.Frames, reopened.GetRecording(id)!.Frames, FrameComparer.Instance);
        Assert.Equal("[{\"name\":\"x\"}]", reopened.GetParametersJson(id));
        var note = Assert.Single(reopened.ListNotes(id));
        Assert.Equal("R0 egitim varsayimi, olcumle degistirilecek.", note.Text);
        Assert.Equal(started.AddMinutes(1), note.CreatedAt);
    }

    [Fact]
    [Trait("Req", "UI-002")]
    public void ListRuns_NewestFirst()
    {
        var rec = ContractSamples.Recording;
        var journal = new RunJournal(DbPath);
        var t0 = new DateTimeOffset(2026, 12, 7, 10, 0, 0, TimeSpan.Zero);
        var older = Guid.NewGuid();
        var newer = Guid.NewGuid();
        journal.SaveRun(Run(older, t0, rec), rec, "[]");
        journal.SaveRun(Run(newer, t0.AddSeconds(5), rec), rec, "[]");

        Assert.Equal([newer, older], journal.ListRuns().Select(r => r.Id));
    }

    [Fact]
    public void UnknownRun_ReturnsNullAndRejectsNote()
    {
        var journal = new RunJournal(DbPath);

        Assert.Null(journal.GetRun(Guid.NewGuid()));
        Assert.Null(journal.GetRecording(Guid.NewGuid()));
        Assert.Throws<KeyNotFoundException>(() => journal.AddNote(Guid.NewGuid(), "x", DateTimeOffset.UnixEpoch));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void EmptyNote_Rejected(string text)
    {
        var rec = ContractSamples.Recording;
        var journal = new RunJournal(DbPath);
        var id = Guid.NewGuid();
        journal.SaveRun(Run(id, DateTimeOffset.UnixEpoch, rec), rec, "[]");

        Assert.Throws<ArgumentException>(() => journal.AddNote(id, text, DateTimeOffset.UnixEpoch));
    }

    [Fact]
    [Trait("Req", "DATA-003")]
    public void SaveRun_RejectsSummaryFromOtherMode()
    {
        var rec = ContractSamples.Recording;
        var journal = new RunJournal(DbPath);
        var run = Run(Guid.NewGuid(), DateTimeOffset.UnixEpoch, rec) with { Source = DataSource.Meas };

        Assert.Throws<ArgumentException>(() => journal.SaveRun(run, rec, "[]"));
    }

    [Fact]
    [Trait("Req", "UI-002")]
    public void RunsSavedWithSchema010_StillOpen()
    {
        var rec = ContractSamples.Recording;
        var id = Guid.NewGuid();
        var journal = new RunJournal(DbPath);
        journal.SaveRun(Run(id, DateTimeOffset.UnixEpoch, rec), rec, "[]");
        using (var c = new SqliteConnection($"Data Source={DbPath}"))
        {
            c.Open();
            using var cmd = c.CreateCommand();
            cmd.CommandText = $"UPDATE runs SET frames_json = replace(frames_json, '\"{SchemaInfo.Version}\"', '\"0.1.0\"')";
            Assert.Equal(1, cmd.ExecuteNonQuery());
        }

        var back = journal.GetRecording(id)!;

        Assert.Equal(rec.Frames.Count, back.Frames.Count);
        Assert.All(back.Frames, f => Assert.Equal(SchemaInfo.Version, f.SchemaVersion));
    }

    [Fact]
    public void NewerFileVersion_Refused()
    {
        new RunJournal(DbPath);
        using (var c = new SqliteConnection($"Data Source={DbPath}"))
        {
            c.Open();
            using var cmd = c.CreateCommand();
            cmd.CommandText = $"PRAGMA user_version = {RunJournal.SchemaVersion + 1}";
            cmd.ExecuteNonQuery();
        }

        SqliteConnection.ClearAllPools();
        Assert.Throws<InvalidOperationException>(() => new RunJournal(DbPath));
    }

    /// <summary>TelemetryFrame liste alani tasidigi icin kayit esitligi referansa bakar; degerleri karsilastir.</summary>
    private sealed class FrameComparer : IEqualityComparer<TelemetryFrame>
    {
        public static readonly FrameComparer Instance = new();

        public bool Equals(TelemetryFrame? a, TelemetryFrame? b) =>
            a is not null && b is not null &&
            a with { GroupVoltages_V = [] } == b with { GroupVoltages_V = [] } &&
            a.GroupVoltages_V.SequenceEqual(b.GroupVoltages_V);

        public int GetHashCode(TelemetryFrame f) => f.Seq.GetHashCode();
    }
}
