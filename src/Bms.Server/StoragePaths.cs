namespace Bms.Server;

/// <summary>Deney gunlugu dosyasinin yeri. Ayar verilmezse kullanicinin uygulama verisi klasoru.</summary>
public static class StoragePaths
{
    public const string ConfigKey = "Storage:DatabasePath";

    public static string Resolve(IConfiguration configuration) =>
        configuration[ConfigKey] is { Length: > 0 } path
            ? path
            : Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData, Environment.SpecialFolderOption.Create),
                "BmsLab",
                "bms-lab.db");
}
