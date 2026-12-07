namespace Bms.Contracts;

/// <summary>Kosunun nasil bittigi.</summary>
[TsExport]
public enum RunEndReason
{
    /// <summary>Senaryonun tum cerceveleri gonderildi.</summary>
    Completed,

    /// <summary>Kullanici durdurdu ya da baglanti koptu; kayit o ana kadarki cerceveleri tutar.</summary>
    Stopped,
}

/// <summary>Deney gunlugundeki bir kosunun ozeti. Cerceveler ayrica alinir.</summary>
[TsExport]
public sealed record RunRecord(
    Guid Id,
    Guid SessionId,
    DataSource Source,
    string PresetId,
    string ScenarioName,
    DateTimeOffset StartedAt,
    double Speed,
    long FrameCount,
    double LastT_s,
    RunEndReason EndReason);

/// <summary>Bir kosuya eklenmis kullanici notu.</summary>
[TsExport]
public sealed record RunNote(long Id, Guid RunId, DateTimeOffset CreatedAt, string Text);

/// <summary>Not ekleme istegi.</summary>
[TsExport]
public sealed record NoteRequest(string Text);
