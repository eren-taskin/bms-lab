namespace Bms.Contracts;

/// <summary>
/// Merkezi veri sozlesmesinin surumu. Sozlesmede geriye uyumsuz bir degisiklik
/// yapildiginda ana surum artirilir; tum telemetri cerceveleri bu degeri tasir.
/// </summary>
public static class SchemaInfo
{
    public const string Version = "0.4.0";

    /// <summary>
    /// Okunabilen eski surumler. 0.1.0'da olcum/koruma, 0.2.0'da firmware, 0.3.0'da termal alanlar
    /// yoktur; okunurken bu alanlar bos (null) kalir, degerler degismez.
    /// </summary>
    public static IReadOnlyList<string> ReadableOlderVersions { get; } = ["0.1.0", "0.2.0", "0.3.0"];
}
