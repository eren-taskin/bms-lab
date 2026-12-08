using System.Security.Cryptography;
using System.Text;
using Bms.Contracts;

namespace Bms.Sil;

/// <summary>
/// Firmware klasoru (depodaki firmware/). Kod paneli yalniz buradaki .c/.h dosyalarini okur;
/// yalniz core/ ve target/ altindakiler yazilabilir. Uretilen bms_params.h ve SIL duzenegi salt okunurdur.
/// </summary>
public sealed class FirmwareWorkspace
{
    private static readonly string[] Folders = ["core", "target", "sil"];
    private static readonly string[] WritableFolders = ["core", "target"];
    private static readonly string[] ReadOnlyFiles = ["core/bms_params.h"];

    public FirmwareWorkspace(string root)
    {
        Root = Path.GetFullPath(root);
        if (!Directory.Exists(Path.Combine(Root, "core")))
        {
            throw new DirectoryNotFoundException($"Firmware klasoru bulunamadi: {Root}");
        }
    }

    public string Root { get; }

    public IReadOnlyList<FirmwareFile> List()
    {
        var files = new List<FirmwareFile>();
        foreach (var folder in Folders)
        {
            var dir = Path.Combine(Root, folder);
            if (!Directory.Exists(dir))
            {
                continue;
            }

            foreach (var path in Directory.EnumerateFiles(dir).Where(IsSource).Order(StringComparer.Ordinal))
            {
                var rel = $"{folder}/{Path.GetFileName(path)}";
                files.Add(new FirmwareFile(rel, !IsWritable(rel), Role(rel)));
            }
        }

        return files;
    }

    public FirmwareFileContent Read(string relative)
    {
        var full = Resolve(relative);
        return new FirmwareFileContent(Normalize(relative), File.ReadAllText(full));
    }

    public void Write(string relative, string text)
    {
        var rel = Normalize(relative);
        if (!IsWritable(rel))
        {
            throw new UnauthorizedAccessException($"{rel} salt okunur.");
        }

        var full = Resolve(rel, mustExist: false);
        if (text.Length > 512 * 1024)
        {
            throw new ArgumentException("Dosya 512 KB'tan buyuk olamaz.", nameof(text));
        }

        File.WriteAllText(full, text.Replace("\r\n", "\n", StringComparison.Ordinal));
    }

    /// <summary>SIL'e giren tum kaynaklarin ozeti; kosu kaydinda hangi kodun calistigini belirtir.</summary>
    public string SourceHash()
    {
        using var sha = SHA256.Create();
        foreach (var f in SilSources())
        {
            var name = Encoding.UTF8.GetBytes(Path.GetRelativePath(Root, f).Replace('\\', '/'));
            sha.TransformBlock(name, 0, name.Length, null, 0);
            var bytes = File.ReadAllBytes(f);
            sha.TransformBlock(bytes, 0, bytes.Length, null, 0);
        }

        sha.TransformFinalBlock([], 0, 0);
        return Convert.ToHexStringLower(sha.Hash!)[..12];
    }

    /// <summary>SIL derlemesine giren dosyalar: core/*.c|h ve sil/*.c|h (target/ hedef karta aittir).</summary>
    public IReadOnlyList<string> SilSources() =>
        new[] { "core", "sil" }
            .SelectMany(f => Directory.EnumerateFiles(Path.Combine(Root, f)).Where(IsSource))
            .Order(StringComparer.Ordinal)
            .ToList();

    private static bool IsSource(string path) =>
        path.EndsWith(".c", StringComparison.Ordinal) || path.EndsWith(".h", StringComparison.Ordinal);

    private static bool IsWritable(string rel) =>
        WritableFolders.Any(f => rel.StartsWith(f + "/", StringComparison.Ordinal)) && !ReadOnlyFiles.Contains(rel);

    private static string Role(string rel) => rel switch
    {
        _ when rel.StartsWith("sil/", StringComparison.Ordinal) => "SIL duzenegi (laboratuvar)",
        _ when rel.StartsWith("target/", StringComparison.Ordinal) => "Hedef kart (STM32 + FreeRTOS), SIL'de derlenmez",
        "core/bms_params.h" => "Ara rapordan uretilir",
        _ => "Firmware cekirdegi (SIL ve hedefte ayni)",
    };

    private static string Normalize(string relative) => relative.Replace('\\', '/').TrimStart('/');

    private string Resolve(string relative, bool mustExist = true)
    {
        var rel = Normalize(relative);
        var parts = rel.Split('/');
        if (parts.Length != 2 || !Folders.Contains(parts[0]) || !IsSource(parts[1]) || parts[1].StartsWith('.'))
        {
            throw new UnauthorizedAccessException($"Izin verilmeyen yol: {relative}");
        }

        var full = Path.GetFullPath(Path.Combine(Root, parts[0], parts[1]));
        if (!full.StartsWith(Root + Path.DirectorySeparatorChar, StringComparison.Ordinal))
        {
            throw new UnauthorizedAccessException($"Izin verilmeyen yol: {relative}");
        }

        if (mustExist && !File.Exists(full))
        {
            throw new FileNotFoundException($"Dosya yok: {rel}");
        }

        return full;
    }
}
