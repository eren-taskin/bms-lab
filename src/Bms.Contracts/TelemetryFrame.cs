namespace Bms.Contracts;

/// <summary>
/// Bir zaman adiminda paketin durumu. Faz 1a'da yalnizca paket buyuklukleri ve grup
/// gerilimleri vardir; sicaklik, kontaktor ve koruma alanlari sonraki fazlarda eklenir.
/// </summary>
[TsExport]
public sealed record TelemetryFrame(
    string SchemaVersion,
    Guid SessionId,
    DataSource Source,
    long Seq,
    double T_s,
    double PackVoltage_V,
    double PackCurrent_A,
    double PackSoc,
    IReadOnlyList<double> GroupVoltages_V);
