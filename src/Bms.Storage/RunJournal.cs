using System.Globalization;
using System.Text.Json;
using Bms.Contracts;
using Microsoft.Data.Sqlite;

namespace Bms.Storage;

/// <summary>
/// Deney gunlugu: kosular, cerceveleri, kullanilan parametreler ve notlar tek bir SQLite
/// dosyasinda kalici tutulur (gereksinim UI-002). Her cagri kendi baglantisini acar;
/// sinif birden fazla is parcacigindan kullanilabilir.
/// </summary>
public sealed class RunJournal
{
    /// <summary>Dosya bicimi surumu; sema degisince artar ve gecis eklenir.</summary>
    public const int SchemaVersion = 1;

    public const int MaxNoteLength = 10_000;

    private readonly string connectionString;

    public RunJournal(string databasePath)
    {
        DatabasePath = Path.GetFullPath(databasePath);
        Directory.CreateDirectory(Path.GetDirectoryName(DatabasePath)!);
        connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = DatabasePath,
            Mode = SqliteOpenMode.ReadWriteCreate,
            ForeignKeys = true,
        }.ToString();
        Migrate();
    }

    public string DatabasePath { get; }

    /// <summary>Kosuyu, cercevelerini ve o kosuda gecerli parametre JSON'unu kaydeder.</summary>
    public void SaveRun(RunRecord run, TelemetryRecording recording, string parametersJson)
    {
        if (run.SessionId != recording.SessionId || run.Source != recording.Source)
        {
            throw new ArgumentException("Kosu ozeti ile kayit ayni oturuma ve kipe ait olmali.", nameof(recording));
        }

        if (run.FrameCount != recording.Frames.Count)
        {
            throw new ArgumentException("FrameCount kayittaki cerceve sayisiyla ayni olmali.", nameof(run));
        }

        using var c = Open();
        using var cmd = c.CreateCommand();
        cmd.CommandText = """
            INSERT INTO runs (id, session_id, source, preset_id, scenario_name, started_at, speed,
                              frame_count, last_t_s, end_reason, parameters_json, frames_json)
            VALUES ($id, $session, $source, $preset, $name, $started, $speed,
                    $count, $last, $end, $params, $frames)
            """;
        cmd.Parameters.AddWithValue("$id", run.Id.ToString());
        cmd.Parameters.AddWithValue("$session", run.SessionId.ToString());
        cmd.Parameters.AddWithValue("$source", run.Source.ToString());
        cmd.Parameters.AddWithValue("$preset", run.PresetId);
        cmd.Parameters.AddWithValue("$name", run.ScenarioName);
        cmd.Parameters.AddWithValue("$started", run.StartedAt.ToString("O", CultureInfo.InvariantCulture));
        cmd.Parameters.AddWithValue("$speed", run.Speed);
        cmd.Parameters.AddWithValue("$count", run.FrameCount);
        cmd.Parameters.AddWithValue("$last", run.LastT_s);
        cmd.Parameters.AddWithValue("$end", run.EndReason.ToString());
        cmd.Parameters.AddWithValue("$params", parametersJson);
        cmd.Parameters.AddWithValue("$frames", JsonSerializer.Serialize(recording.Frames, ContractJson.Options));
        cmd.ExecuteNonQuery();
    }

    /// <summary>En yeni kosu basta olacak sekilde tum kosu ozetleri.</summary>
    public IReadOnlyList<RunRecord> ListRuns()
    {
        using var c = Open();
        using var cmd = c.CreateCommand();
        cmd.CommandText = $"SELECT {RunColumns} FROM runs ORDER BY started_at DESC, id";
        using var r = cmd.ExecuteReader();
        var list = new List<RunRecord>();
        while (r.Read())
        {
            list.Add(ReadRun(r));
        }

        return list;
    }

    public RunRecord? GetRun(Guid id)
    {
        using var c = Open();
        using var cmd = c.CreateCommand();
        cmd.CommandText = $"SELECT {RunColumns} FROM runs WHERE id = $id";
        cmd.Parameters.AddWithValue("$id", id.ToString());
        using var r = cmd.ExecuteReader();
        return r.Read() ? ReadRun(r) : null;
    }

    /// <summary>Kaydi yeniden kurar; boylece DATA-003 denetimleri okumada da calisir.</summary>
    public TelemetryRecording? GetRecording(Guid id)
    {
        var run = GetRun(id);
        var json = Scalar("SELECT frames_json FROM runs WHERE id = $id", id);
        if (run is null || json is null)
        {
            return null;
        }

        var recording = new TelemetryRecording(run.SessionId, run.Source);
        foreach (var f in JsonSerializer.Deserialize<List<TelemetryFrame>>(json, ContractJson.Options) ?? [])
        {
            recording.Append(TelemetryRecording.UpgradeToCurrent(f));
        }

        return recording;
    }

    public string? GetParametersJson(Guid id) => Scalar("SELECT parameters_json FROM runs WHERE id = $id", id);

    public RunNote AddNote(Guid runId, string text, DateTimeOffset now)
    {
        text = text.Trim();
        if (text.Length == 0 || text.Length > MaxNoteLength)
        {
            throw new ArgumentException($"Not 1 ile {MaxNoteLength} karakter arasinda olmali.", nameof(text));
        }

        if (GetRun(runId) is null)
        {
            throw new KeyNotFoundException($"Kosu bulunamadi: {runId}");
        }

        using var c = Open();
        using var cmd = c.CreateCommand();
        cmd.CommandText = """
            INSERT INTO notes (run_id, created_at, text) VALUES ($run, $at, $text);
            SELECT last_insert_rowid();
            """;
        cmd.Parameters.AddWithValue("$run", runId.ToString());
        cmd.Parameters.AddWithValue("$at", now.ToString("O", CultureInfo.InvariantCulture));
        cmd.Parameters.AddWithValue("$text", text);
        var id = (long)cmd.ExecuteScalar()!;
        return new RunNote(id, runId, now, text);
    }

    public IReadOnlyList<RunNote> ListNotes(Guid runId)
    {
        using var c = Open();
        using var cmd = c.CreateCommand();
        cmd.CommandText = "SELECT id, run_id, created_at, text FROM notes WHERE run_id = $run ORDER BY id";
        cmd.Parameters.AddWithValue("$run", runId.ToString());
        using var r = cmd.ExecuteReader();
        var list = new List<RunNote>();
        while (r.Read())
        {
            list.Add(new RunNote(
                r.GetInt64(0),
                Guid.Parse(r.GetString(1)),
                DateTimeOffset.Parse(r.GetString(2), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind),
                r.GetString(3)));
        }

        return list;
    }

    private const string RunColumns =
        "id, session_id, source, preset_id, scenario_name, started_at, speed, frame_count, last_t_s, end_reason";

    private static RunRecord ReadRun(SqliteDataReader r) => new(
        Guid.Parse(r.GetString(0)),
        Guid.Parse(r.GetString(1)),
        Enum.Parse<DataSource>(r.GetString(2)),
        r.GetString(3),
        r.GetString(4),
        DateTimeOffset.Parse(r.GetString(5), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind),
        r.GetDouble(6),
        r.GetInt64(7),
        r.GetDouble(8),
        Enum.Parse<RunEndReason>(r.GetString(9)));

    private string? Scalar(string sql, Guid id)
    {
        using var c = Open();
        using var cmd = c.CreateCommand();
        cmd.CommandText = sql;
        cmd.Parameters.AddWithValue("$id", id.ToString());
        return cmd.ExecuteScalar() as string;
    }

    private SqliteConnection Open()
    {
        var c = new SqliteConnection(connectionString);
        c.Open();
        return c;
    }

    private void Migrate()
    {
        using var c = Open();
        using var check = c.CreateCommand();
        check.CommandText = "PRAGMA user_version";
        var version = Convert.ToInt32(check.ExecuteScalar(), CultureInfo.InvariantCulture);
        if (version > SchemaVersion)
        {
            throw new InvalidOperationException(
                $"Gunluk dosyasi daha yeni bir surumle yazilmis ({version} > {SchemaVersion}): {DatabasePath}");
        }

        if (version == SchemaVersion)
        {
            return;
        }

        using var tx = c.BeginTransaction();
        using var cmd = c.CreateCommand();
        cmd.Transaction = tx;
        cmd.CommandText = $"""
            CREATE TABLE runs (
                id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                source TEXT NOT NULL,
                preset_id TEXT NOT NULL,
                scenario_name TEXT NOT NULL,
                started_at TEXT NOT NULL,
                speed REAL NOT NULL,
                frame_count INTEGER NOT NULL,
                last_t_s REAL NOT NULL,
                end_reason TEXT NOT NULL,
                parameters_json TEXT NOT NULL,
                frames_json TEXT NOT NULL
            );
            CREATE TABLE notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                run_id TEXT NOT NULL REFERENCES runs(id),
                created_at TEXT NOT NULL,
                text TEXT NOT NULL
            );
            CREATE INDEX notes_run ON notes(run_id);
            PRAGMA user_version = {SchemaVersion};
            """;
        cmd.ExecuteNonQuery();
        tx.Commit();
    }
}
