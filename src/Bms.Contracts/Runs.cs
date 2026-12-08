namespace Bms.Contracts;

/// <summary>Arayuze sunulan hazir senaryo ozeti.</summary>
[TsExport]
public sealed record ScenarioSummary(string Id, string Name, string Description, double Duration_s, double Dt_s, double FramePeriod_s);

/// <summary>
/// Canli kosu istegi. Speed = 1 gercek zaman, 10 on kat hizli; 0 bekleme olmadan
/// en hizli akis (testler icin). Settings null ise ara rapordaki degerler kullanilir.
/// </summary>
[TsExport]
public sealed record RunRequest(
    string PresetId,
    double Speed,
    BmsSettings? Settings = null,
    ControllerKind Controller = ControllerKind.Reference,
    SilOptions? Sil = null,
    IReadOnlyList<NtcPlacement>? NtcPlacements = null);

/// <summary>Kosuda kontaktoru kim yonetir.</summary>
[TsExport]
public enum ControllerKind
{
    /// <summary>C# referans olcum zinciri ve korumasi (SIM).</summary>
    Reference,

    /// <summary>Kullanicinin firmware C kodu, bilgisayarda derlenip kapali dongude (SIL).</summary>
    Firmware,
}

/// <summary>
/// SIL'deki sanal ADC'nin bozuculari. Dalgalanma frekansi ara rapordan (8 kHz ve ustu);
/// genlik, gurultu ve gercek besleme egitim varsayimidir.
/// </summary>
[TsExport]
public sealed record SilOptions(double RippleAmp_A, double RippleHz, double Vdda_V, double NoiseLsb, int Seed);

/// <summary>Bir firmware derleme tanisi (gcc/clang bicimi).</summary>
[TsExport]
public sealed record BuildDiagnostic(string File, int Line, int Column, string Severity, string Message);

/// <summary>Firmware derleme sonucu.</summary>
[TsExport]
public sealed record FirmwareBuildResult(bool Ok, string Compiler, IReadOnlyList<BuildDiagnostic> Diagnostics, string Output);

/// <summary>Kod panelindeki bir dosya.</summary>
[TsExport]
public sealed record FirmwareFile(string Path, bool ReadOnly, string Role);

/// <summary>Dosya icerigi (okuma ve kaydetme).</summary>
[TsExport]
public sealed record FirmwareFileContent(string Path, string Text);

/// <summary>Son SIL kosusunun konsol ciktisi ve gorev tablosu.</summary>
[TsExport]
public sealed record FirmwareRunLog(IReadOnlyList<string> Console, IReadOnlyList<FirmwareTask> Tasks, string? Error);

/// <summary>Firmware'in gorev tablosundaki bir satir (bms_tasks[]).</summary>
[TsExport]
public sealed record FirmwareTask(string Name, int Period_ms, int Priority);

/// <summary>Ders listesindeki bir ders.</summary>
[TsExport]
public sealed record LessonSummary(string Id, string Title, IReadOnlyList<string> Files);

/// <summary>Dersin Markdown icerigi.</summary>
[TsExport]
public sealed record Lesson(string Id, string Title, IReadOnlyList<string> Files, string Markdown);
