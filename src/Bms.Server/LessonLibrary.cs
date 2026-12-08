using Bms.Contracts;

namespace Bms.Server;

/// <summary>
/// content/lessons/*.md dersleri. Ilk "# " satiri baslik; "<!-- files: core/bms_adc.c, ... -->"
/// satiri dersin ilgili oldugu firmware dosyalaridir (kod panelinde dersi o dosyanin yanina koyar).
/// </summary>
public sealed class LessonLibrary(string contentRoot)
{
    private string Dir => Path.Combine(contentRoot, "lessons");

    public IReadOnlyList<LessonSummary> List() =>
        Directory.Exists(Dir)
            ? Directory.EnumerateFiles(Dir, "*.md").Order(StringComparer.Ordinal)
                .Select(f => Parse(Path.GetFileNameWithoutExtension(f), File.ReadAllText(f)))
                .Select(l => new LessonSummary(l.Id, l.Title, l.Files))
                .ToList()
            : [];

    public Lesson? Get(string id)
    {
        if (id.Length == 0 || id.Any(c => !(char.IsAsciiLetterOrDigit(c) || c == '-')))
        {
            return null;
        }

        var path = Path.Combine(Dir, id + ".md");
        return File.Exists(path) ? Parse(id, File.ReadAllText(path)) : null;
    }

    private static Lesson Parse(string id, string markdown)
    {
        var lines = markdown.Replace("\r\n", "\n", StringComparison.Ordinal).Split('\n');
        var title = lines.FirstOrDefault(l => l.StartsWith("# ", StringComparison.Ordinal))?[2..].Trim() ?? id;
        var filesLine = lines.FirstOrDefault(l => l.StartsWith("<!-- files:", StringComparison.Ordinal));
        var files = filesLine is null
            ? []
            : filesLine["<!-- files:".Length..].Replace("-->", string.Empty, StringComparison.Ordinal)
                .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
                .ToList();
        return new Lesson(id, title, files, markdown);
    }
}
