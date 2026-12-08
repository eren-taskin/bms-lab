namespace Bms.Contracts;

/// <summary>
/// Fiziksel batarya paketindeki bir modulun yerlesimi (ara rapor Tablo 1: 4 x 8S8P + 1 x 3S8P).
/// Slave AFE entegresi raporda secilmedigi icin SlaveAfeFinalized = false'tur (PHY-001).
/// </summary>
[TsExport]
public sealed record ModuleLayout(
    int Index,
    string Name,
    int SeriesCount,
    int ParallelCount,
    int FirstSeriesGroup,
    int FirstCellIndex,
    int CellCount,
    bool SlaveAfeFinalized);

/// <summary>
/// Tek bir NTC sicaklik sensorunun fiziksel yerlesim koordinati.
/// Modul indeksi (0..4), modul ici seri satiri ve paralel sutunu ile bir hucreye oturur.
/// </summary>
[TsExport]
public sealed record NtcPlacement(
    string Id,
    string Label,
    int ModuleIndex,
    int LocalRow,
    int ParallelCol);

/// <summary>
/// Termal ag modeli icin lab varsayimlari (ara raporda olmayan degerler; arayuzde acikca etiketlenir).
/// </summary>
[TsExport]
public sealed record PackThermalAssumptions(
    double CellThermalCap_JperK,
    double CellToCellConductance_WperK,
    double AmbientBaseConductance_WperK,
    double AmbientEdgeConductance_WperK,
    double CellThermalExtraResistance_Ohm,
    double NtcTimeConstant_s,
    string SourceNote);

/// <summary>
/// Fiziksel paketin topolojisi, ara rapor sicaklik sinirlari, varsayilan NTC yerlesimleri ve
/// termal lab varsayimlari (GET /api/pack/layout).
/// </summary>
[TsExport]
public sealed record PackLayout(
    int TotalCells,
    int SeriesCount,
    int ParallelCount,
    int MinNtcPerModule,
    double ChargeTempMin_C,
    double ChargeTempMax_C,
    double DischargeTempMax_C,
    IReadOnlyList<ModuleLayout> Modules,
    IReadOnlyList<NtcPlacement> DefaultNtcPlacements,
    IReadOnlyList<NtcPlacement> EdgeOnlyNtcPlacements,
    PackThermalAssumptions ThermalAssumptions);

/// <summary>
/// Bir telemetri cercevesindeki termal durum: 280 hucrenin gercek sicaklik haritasi (lab varsayimi
/// termal ag) ve kontrolcuye giden fiziksel NTC olcumleri ile gercek-olculen farki (PHY-002).
/// </summary>
[TsExport]
public sealed record ThermalValues(
    double TrueMax_C,
    double TrueMin_C,
    int HottestCellIndex,
    double NtcMax_C,
    double NtcMin_C,
    double MaxDelta_C,
    IReadOnlyList<double> NtcTemperatures_C,
    IReadOnlyList<double> CellTemperatures_C)
{
    public bool Equals(ThermalValues? other) =>
        other is not null &&
        TrueMax_C.Equals(other.TrueMax_C) &&
        TrueMin_C.Equals(other.TrueMin_C) &&
        HottestCellIndex == other.HottestCellIndex &&
        NtcMax_C.Equals(other.NtcMax_C) &&
        NtcMin_C.Equals(other.NtcMin_C) &&
        MaxDelta_C.Equals(other.MaxDelta_C) &&
        NtcTemperatures_C.SequenceEqual(other.NtcTemperatures_C) &&
        CellTemperatures_C.SequenceEqual(other.CellTemperatures_C);

    public override int GetHashCode() =>
        HashCode.Combine(TrueMax_C, TrueMin_C, HottestCellIndex, NtcMax_C, NtcMin_C, MaxDelta_C, NtcTemperatures_C.Count, CellTemperatures_C.Count);
}
