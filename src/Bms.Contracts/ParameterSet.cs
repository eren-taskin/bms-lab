using System.Text.Json;
using System.Text.Json.Serialization;

namespace Bms.Contracts;

/// <summary>
/// Adla erisilen, her elemani kaynak etiketli parametre kumesi.
/// JSON'dan yuklenirken etiketi eksik olan parametre reddedilir (gereksinim DATA-001).
/// </summary>
public sealed class ParameterSet
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter(allowIntegerValues: false) },
    };

    private readonly Dictionary<string, ParameterValue> values = new(StringComparer.Ordinal);

    public ParameterSet(IEnumerable<ParameterValue> parameters)
    {
        foreach (var p in parameters)
        {
            p.Validate();
            if (!values.TryAdd(p.Name, p))
            {
                throw new InvalidParameterException($"{p.Name}: ayni ad iki kez tanimlandi.");
            }
        }
    }

    public IReadOnlyCollection<ParameterValue> All => values.Values;

    public ParameterValue this[string name] =>
        values.TryGetValue(name, out var p)
            ? p
            : throw new KeyNotFoundException($"Parametre bulunamadi: {name}");

    public double Value(string name) => this[name].Value;

    public bool Contains(string name) => values.ContainsKey(name);

    public string ToJson() => JsonSerializer.Serialize(values.Values.OrderBy(p => p.Name, StringComparer.Ordinal), JsonOptions);

    /// <summary>JSON dizisinden yukler; eksik alan ya da bilinmeyen kaynak etiketi hata verir.</summary>
    public static ParameterSet FromJson(string json)
    {
        List<RawParameter>? raw;
        try
        {
            raw = JsonSerializer.Deserialize<List<RawParameter>>(json, JsonOptions);
        }
        catch (JsonException ex)
        {
            throw new InvalidParameterException($"Parametre JSON'u okunamadi: {ex.Message}");
        }

        if (raw is null)
        {
            throw new InvalidParameterException("Parametre JSON'u bos.");
        }

        return new ParameterSet(raw.Select(r => new ParameterValue(
            r.Name ?? string.Empty,
            r.Value ?? throw new InvalidParameterException($"{r.Name}: deger eksik."),
            r.Unit ?? string.Empty,
            r.Provenance ?? throw new InvalidParameterException($"{r.Name}: kaynak etiketi (provenance) eksik."),
            r.SourceRef ?? string.Empty,
            r.Note)));
    }

    private sealed record RawParameter(
        string? Name,
        double? Value,
        string? Unit,
        ParameterProvenance? Provenance,
        string? SourceRef,
        string? Note);
}
