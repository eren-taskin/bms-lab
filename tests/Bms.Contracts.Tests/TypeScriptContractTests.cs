using Bms.Contracts;

namespace Bms.Contracts.Tests;

/// <summary>
/// Depodaki TypeScript tipleri ve JSON ornekleri C# sozlesmesinden uretilenle ayni olmali.
/// Bu test kirilirsa: `dotnet run --project tools/Bms.ContractGen`.
/// </summary>
public class TypeScriptContractTests
{
    [Fact]
    [Trait("Req", "DATA-004")]
    public void GeneratedTypeScript_IsUpToDate()
    {
        var committed = File.ReadAllText(Path.Combine(RepoRoot(), TypeScriptGenerator.OutputPath));

        Assert.Equal(TypeScriptGenerator.Generate(), committed);
    }

    [Fact]
    [Trait("Req", "DATA-004")]
    public void Fixtures_AreUpToDate()
    {
        foreach (var (name, json) in ContractSamples.Fixtures())
        {
            var committed = File.ReadAllText(Path.Combine(RepoRoot(), ContractSamples.FixtureDirectory, name));
            Assert.Equal(json, committed);
        }
    }

    [Fact]
    [Trait("Req", "DATA-004")]
    public void Generated_UsesTextEnumsAndCamelCase()
    {
        var ts = TypeScriptGenerator.Generate();

        Assert.Contains("export type DataSource = 'Sim' | 'Pil' | 'Sil' | 'Meas' | 'Replay'", ts);
        Assert.Contains("  packVoltage_V: number\n", ts);
        Assert.Contains("  source: DataSource\n", ts);
        Assert.Contains($"export const SCHEMA_VERSION = '{SchemaInfo.Version}'", ts);
    }

    private static string RepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "BmsLab.sln")))
        {
            dir = dir.Parent;
        }

        return dir?.FullName ?? throw new InvalidOperationException("BmsLab.sln bulunamadi.");
    }
}
