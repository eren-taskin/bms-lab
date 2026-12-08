using System.Reflection;
using System.Text;

namespace Bms.Contracts;

/// <summary>
/// [TsExport] isaretli sozlesme tiplerinden TypeScript tanimlari uretir. Alan adlari
/// <see cref="ContractJson"/> ile ayni (camelCase), enum'lar metin birlesimi olarak yazilir.
/// Her arayuz icin alan listesi de uretilir; web tarafindaki sozlesme testi bunu kullanir.
/// </summary>
public static class TypeScriptGenerator
{
    public const string OutputPath = "web/src/contracts/generated.ts";

    public static string Generate()
    {
        var types = typeof(TsExportAttribute).Assembly.GetTypes()
            .Where(t => t.GetCustomAttribute<TsExportAttribute>() is not null)
            .OrderBy(t => t.IsEnum ? 0 : 1)
            .ThenBy(t => t.Name, StringComparer.Ordinal)
            .ToList();

        var sb = new StringBuilder();
        sb.Append("// Bu dosya Bms.Contracts'tan uretilir; elle degistirme.\n");
        sb.Append("// Yeniden uretmek icin: dotnet run --project tools/Bms.ContractGen\n\n");
        sb.Append($"export const SCHEMA_VERSION = '{SchemaInfo.Version}'\n");

        foreach (var type in types)
        {
            sb.Append('\n');
            if (type.IsEnum)
            {
                var names = Enum.GetNames(type).Select(n => $"'{n}'");
                sb.Append($"export type {type.Name} = {string.Join(" | ", names)}\n");
                sb.Append($"export const {type.Name}Values = [{string.Join(", ", names)}] as const\n");
                continue;
            }

            var nullability = new NullabilityInfoContext();
            var props = type.GetProperties(BindingFlags.Public | BindingFlags.Instance)
                .Where(p => p.GetIndexParameters().Length == 0 && p.Name != "EqualityContract")
                .OrderBy(p => p.MetadataToken)
                .ToList();

            sb.Append($"export interface {type.Name} {{\n");
            foreach (var p in props)
            {
                var nullable = nullability.Create(p).ReadState == NullabilityState.Nullable;
                sb.Append($"  {JsonName(p)}: {TsType(p.PropertyType)}{(nullable ? " | null" : string.Empty)}\n");
            }

            sb.Append("}\n");
            sb.Append($"export const {type.Name}Fields = [{string.Join(", ", props.Select(p => $"'{JsonName(p)}'"))}] as const\n");
        }

        return sb.ToString();
    }

    private static string JsonName(PropertyInfo p) =>
        ContractJson.Options.PropertyNamingPolicy!.ConvertName(p.Name);

    private static string TsType(Type t)
    {
        var underlying = Nullable.GetUnderlyingType(t);
        if (underlying is not null)
        {
            // "| null" ozellik duzeyinde NullabilityInfoContext ile eklenir.
            return TsType(underlying);
        }

        if (t == typeof(string) || t == typeof(Guid) || t == typeof(DateTimeOffset))
        {
            return "string";
        }

        if (t == typeof(bool))
        {
            return "boolean";
        }

        if (t == typeof(double) || t == typeof(float) || t == typeof(int) || t == typeof(long) || t == typeof(decimal))
        {
            return "number";
        }

        if (t.IsEnum)
        {
            return t.Name;
        }

        if (t.IsArray)
        {
            return TsType(t.GetElementType()!) + "[]";
        }

        if (t.IsGenericType && t.GetGenericArguments().Length == 1 &&
            typeof(System.Collections.IEnumerable).IsAssignableFrom(t))
        {
            return TsType(t.GetGenericArguments()[0]) + "[]";
        }

        if (t.GetCustomAttribute<TsExportAttribute>() is not null)
        {
            return t.Name;
        }

        throw new NotSupportedException($"TypeScript karsiligi tanimsiz tip: {t.FullName}");
    }
}
