using Bms.Contracts;
using Bms.Core.Firmware;

// Kullanim: depo kokunden `dotnet run --project tools/Bms.ContractGen`
// TypeScript tiplerini, sozlesme orneklerini (fixture) ve firmware parametre basligini yeniden uretir.
var root = Directory.GetCurrentDirectory();
while (!File.Exists(Path.Combine(root, "BmsLab.sln")))
{
    root = Directory.GetParent(root)?.FullName
        ?? throw new InvalidOperationException("BmsLab.sln bulunamadi; komutu depo icinden calistirin.");
}

Write(TypeScriptGenerator.OutputPath, TypeScriptGenerator.Generate());
Write(FirmwareParamsHeader.OutputPath, FirmwareParamsHeader.Generate());
foreach (var (name, json) in ContractSamples.Fixtures())
{
    Write(Path.Combine(ContractSamples.FixtureDirectory, name), json);
}

void Write(string relative, string content)
{
    var path = Path.Combine(root, relative);
    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
    File.WriteAllText(path, content);
    Console.WriteLine($"Yazildi: {relative}");
}
