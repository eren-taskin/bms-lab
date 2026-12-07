using System.Text.Json;
using System.Text.Json.Serialization;

namespace Bms.Contracts;

/// <summary>
/// Sozlesmenin JSON bicimi: alan adlari camelCase, enum'lar metin. Sunucu (REST ve SignalR),
/// TypeScript uretici ve testler ayni ayarlari kullanir.
/// </summary>
public static class ContractJson
{
    public static JsonSerializerOptions Options { get; } = Configure(new JsonSerializerOptions());

    public static JsonSerializerOptions Configure(JsonSerializerOptions options)
    {
        options.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
        options.Converters.Add(new JsonStringEnumConverter(allowIntegerValues: false));
        return options;
    }
}
