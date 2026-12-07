using System.Reflection;

namespace Bms.Core.Tests;

/// <summary>
/// Plan, Bolum 4: simulasyon cekirdegi web ve donanim kutuphanelerinden bagimsizdir.
/// Bu testler cekirdege ve yan katmanlara yanlis bagimlilik eklenmesini yakalar.
/// </summary>
public class ArchitectureTests
{
    private static readonly string[] WebAndHardware =
        ["Microsoft.AspNetCore", "System.IO.Ports", "Bms.Server", "Bms.Hardware", "Bms.Storage", "Bms.Desktop"];

    [Theory]
    [Trait("Req", "INF-004")]
    [InlineData("Bms.Contracts")]
    [InlineData("Bms.Core")]
    public void Assembly_DoesNotReferenceWebOrHardware(string assemblyName)
    {
        var references = Assembly.Load(assemblyName)
            .GetReferencedAssemblies()
            .Select(a => a.Name ?? string.Empty);

        foreach (var reference in references)
        {
            Assert.DoesNotContain(WebAndHardware, forbidden => reference.StartsWith(forbidden, StringComparison.Ordinal));
        }
    }

    [Theory]
    [Trait("Req", "INF-004")]
    [InlineData("Bms.Core")]
    [InlineData("Bms.Hardware")]
    [InlineData("Bms.Storage")]
    public void ProjectFile_ReferencesOnlyContracts(string project)
    {
        var csproj = Path.Combine(RepoRoot(), "src", project, project + ".csproj");
        var text = File.ReadAllText(csproj);

        Assert.Contains("Bms.Contracts.csproj", text);
        Assert.DoesNotContain("Microsoft.AspNetCore", text);
        foreach (var other in new[] { "Bms.Core.csproj", "Bms.Hardware.csproj", "Bms.Storage.csproj", "Bms.Server.csproj" })
        {
            if (other != project + ".csproj")
            {
                Assert.DoesNotContain(other, text);
            }
        }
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
