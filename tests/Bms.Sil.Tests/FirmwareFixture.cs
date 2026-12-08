namespace Bms.Sil.Tests;

/// <summary>Depodaki firmware/ klasorunun gecici bir kopyasi; testler orijinali degistirmez.</summary>
public sealed class FirmwareCopy : IDisposable
{
    public FirmwareCopy()
    {
        Root = Path.Combine(Path.GetTempPath(), "bms-fw-" + Guid.NewGuid().ToString("N"));
        Copy(Path.Combine(RepoRoot(), "firmware"), Root);
        Workspace = new FirmwareWorkspace(Root);
        Builder = new FirmwareBuilder(Workspace);
    }

    public string Root { get; }

    public FirmwareWorkspace Workspace { get; }

    public FirmwareBuilder Builder { get; }

    public static string RepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "BmsLab.sln")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new DirectoryNotFoundException("BmsLab.sln");
    }

    public void Replace(string relative, string oldText, string newText)
    {
        var text = Workspace.Read(relative).Text;
        Assert.Contains(oldText, text, StringComparison.Ordinal);
        File.WriteAllText(Path.Combine(Root, relative), text.Replace(oldText, newText, StringComparison.Ordinal));
    }

    public void Dispose() => Directory.Delete(Root, recursive: true);

    private static void Copy(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var f in Directory.EnumerateFiles(from))
        {
            File.Copy(f, Path.Combine(to, Path.GetFileName(f)));
        }

        foreach (var d in Directory.EnumerateDirectories(from))
        {
            Copy(d, Path.Combine(to, Path.GetFileName(d)));
        }
    }
}
