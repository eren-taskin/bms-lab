using Bms.Contracts;

namespace Bms.Server;

/// <summary>
/// Firmware ve ders iceriginin yeri. Ayar verilmezse sunucunun calistigi yerden yukari dogru
/// BmsLab.sln aranir (gelistirme duzeni: depo icinden calisma).
/// </summary>
public static class RepoPaths
{
    public const string FirmwareKey = "Firmware:Root";
    public const string ContentKey = "Content:Root";

    public static string Firmware(IConfiguration c, IHostEnvironment env) =>
        c[FirmwareKey] is { Length: > 0 } p ? p : Path.Combine(RepoRoot(env), "firmware");

    public static string Content(IConfiguration c, IHostEnvironment env) =>
        c[ContentKey] is { Length: > 0 } p ? p : Path.Combine(RepoRoot(env), "content");

    private static string RepoRoot(IHostEnvironment env)
    {
        foreach (var start in new[] { env.ContentRootPath, AppContext.BaseDirectory })
        {
            var dir = new DirectoryInfo(start);
            while (dir is not null)
            {
                if (File.Exists(Path.Combine(dir.FullName, "BmsLab.sln")))
                {
                    return dir.FullName;
                }

                dir = dir.Parent;
            }
        }

        throw new DirectoryNotFoundException($"BmsLab.sln bulunamadi; {FirmwareKey} ve {ContentKey} ayarlarini verin.");
    }
}

/// <summary>Son SIL kosusunun konsolu ve gorev tablosu (kod panelinde gosterilir).</summary>
public sealed class FirmwareRunLogStore
{
    private FirmwareRunLog last = new([], [], null);

    public FirmwareRunLog Last
    {
        get => Volatile.Read(ref last);
        set => Volatile.Write(ref last, value);
    }
}
