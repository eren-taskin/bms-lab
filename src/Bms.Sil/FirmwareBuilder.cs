using System.Diagnostics;
using System.Text;
using System.Text.RegularExpressions;
using Bms.Contracts;

namespace Bms.Sil;

/// <summary>Bir derlemenin sonucu ve basariliysa calistirilabilir dosyanin yolu.</summary>
public sealed record SilBuild(FirmwareBuildResult Result, string? ExecutablePath, string SourceHash);

/// <summary>
/// firmware/core ve firmware/sil'i bilgisayarin C derleyicisiyle derler. Derleyici CC ortam
/// degiskeninden ya da PATH'teki cc/gcc/clang'dan secilir. macOS'ta Xcode Command Line Tools gerekir.
/// </summary>
public sealed partial class FirmwareBuilder(FirmwareWorkspace workspace)
{
    public const string MissingCompilerMessage =
        "C derleyicisi bulunamadi. macOS'ta Terminal'de `xcode-select --install` ile Command Line Tools'u kur; " +
        "Linux'ta gcc ya da clang kur. Farkli bir derleyici icin CC ortam degiskenini ayarla.";

    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(60);

    public SilBuild Build()
    {
        var hash = workspace.SourceHash();
        var compiler = FindCompiler();
        if (compiler is null)
        {
            return new SilBuild(new FirmwareBuildResult(false, string.Empty, [], MissingCompilerMessage), null, hash);
        }

        var outDir = Path.Combine(Path.GetTempPath(), "bms-lab-sil", hash);
        Directory.CreateDirectory(outDir);
        var exe = Path.Combine(outDir, OperatingSystem.IsWindows() ? "bms_sil.exe" : "bms_sil");

        var args = new List<string> { "-std=c11", "-Wall", "-Wextra", "-O2", "-fdiagnostics-color=never", "-Icore", "-Isil" };
        args.AddRange(workspace.SilSources()
            .Where(f => f.EndsWith(".c", StringComparison.Ordinal))
            .Select(f => Path.GetRelativePath(workspace.Root, f).Replace('\\', '/')));
        args.AddRange(["-o", exe, "-lm"]);

        var psi = new ProcessStartInfo(compiler)
        {
            WorkingDirectory = workspace.Root,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };
        foreach (var a in args)
        {
            psi.ArgumentList.Add(a);
        }

        using var p = Process.Start(psi) ?? throw new InvalidOperationException("Derleyici baslatilamadi.");
        var stderr = p.StandardError.ReadToEndAsync();
        var stdout = p.StandardOutput.ReadToEndAsync();
        if (!p.WaitForExit(Timeout))
        {
            p.Kill(entireProcessTree: true);
            return new SilBuild(new FirmwareBuildResult(false, compiler, [], "Derleme 60 s'de bitmedi."), null, hash);
        }

        var output = (stdout.Result + stderr.Result).Trim();
        var diagnostics = ParseDiagnostics(output);
        var ok = p.ExitCode == 0 && File.Exists(exe);
        return new SilBuild(new FirmwareBuildResult(ok, $"{compiler} {string.Join(' ', args.Take(5))}", diagnostics, output), ok ? exe : null, hash);
    }

    /// <summary>gcc/clang tanilarini ayiklar: dosya:satir:sutun: tur: mesaj.</summary>
    public static IReadOnlyList<BuildDiagnostic> ParseDiagnostics(string output) =>
        DiagnosticLine().Matches(output)
            .Select(m => new BuildDiagnostic(
                m.Groups["file"].Value.Replace('\\', '/'),
                int.Parse(m.Groups["line"].Value, System.Globalization.CultureInfo.InvariantCulture),
                int.Parse(m.Groups["col"].Value, System.Globalization.CultureInfo.InvariantCulture),
                m.Groups["sev"].Value == "fatal error" ? "error" : m.Groups["sev"].Value,
                m.Groups["msg"].Value.Trim()))
            .ToList();

    private static string? FindCompiler()
    {
        var fromEnv = Environment.GetEnvironmentVariable("CC");
        if (!string.IsNullOrWhiteSpace(fromEnv))
        {
            return fromEnv;
        }

        var path = Environment.GetEnvironmentVariable("PATH") ?? string.Empty;
        foreach (var name in new[] { "cc", "gcc", "clang" })
        {
            foreach (var dir in path.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
            {
                var candidate = Path.Combine(dir, OperatingSystem.IsWindows() ? name + ".exe" : name);
                if (File.Exists(candidate))
                {
                    return candidate;
                }
            }
        }

        return null;
    }

    [GeneratedRegex(@"^(?<file>[^\s:][^:\n]*):(?<line>\d+):(?<col>\d+): (?<sev>fatal error|error|warning|note): (?<msg>.*)$", RegexOptions.Multiline)]
    private static partial Regex DiagnosticLine();
}
