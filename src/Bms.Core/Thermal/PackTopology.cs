using Bms.Contracts;
using Bms.Core.Parameters;

namespace Bms.Core.Thermal;

/// <summary>Fiziksel paketteki bir hucrenin konumu ve acik kenar sayisi.</summary>
public sealed record CellCoordinate(
    int CellIndex,
    int ModuleIndex,
    int SeriesGroup,
    int LocalRow,
    int ParallelCol,
    int ExposedEdges);

/// <summary>
/// 35S8P paketin fiziksel modul ve hucre yerlesimi (ara rapor Tablo 1: 4 x 8S8P + 1 x 3S8P, 280 hucre).
/// Moduller 5 slave kartina karsilik gelir; AFE entegresi raporda secilmedigi icin belirsiz isaretlenir (PHY-001).
/// </summary>
public sealed class PackTopology
{
    public const int MaxNtcCount = 16;

    private PackTopology(
        int seriesCount,
        int parallelCount,
        IReadOnlyList<ModuleLayout> modules,
        IReadOnlyList<CellCoordinate> cells)
    {
        SeriesCount = seriesCount;
        ParallelCount = parallelCount;
        Modules = modules;
        Cells = cells;
    }

    public int SeriesCount { get; }

    public int ParallelCount { get; }

    public int TotalCells => Cells.Count;

    public IReadOnlyList<ModuleLayout> Modules { get; }

    public IReadOnlyList<CellCoordinate> Cells { get; }

    /// <summary>Verilen paket tanimindan fiziksel modul topolojisi uretir (35S -> 4x8S + 1x3S).</summary>
    public static PackTopology ForPack(PackDefinition pack)
    {
        var series = pack.Series;
        var parallel = pack.Parallel;
        var moduleSeries = PartitionSeries(series);

        var modules = new List<ModuleLayout>(moduleSeries.Count);
        var cells = new List<CellCoordinate>(series * parallel);

        var firstSeries = 0;
        var firstCell = 0;
        for (var m = 0; m < moduleSeries.Count; m++)
        {
            var rows = moduleSeries[m];
            var cellCount = rows * parallel;
            modules.Add(new ModuleLayout(
                m,
                $"M{m + 1} ({rows}S{parallel}P)",
                rows,
                parallel,
                firstSeries,
                firstCell,
                cellCount,
                SlaveAfeFinalized: false));

            for (var r = 0; r < rows; r++)
            {
                for (var c = 0; c < parallel; c++)
                {
                    var exposed = 0;
                    if (r == 0) exposed++;
                    if (r == rows - 1) exposed++;
                    if (c == 0) exposed++;
                    if (c == parallel - 1) exposed++;

                    cells.Add(new CellCoordinate(
                        firstCell + (r * parallel) + c,
                        m,
                        firstSeries + r,
                        r,
                        c,
                        exposed));
                }
            }

            firstSeries += rows;
            firstCell += cellCount;
        }

        return new PackTopology(series, parallel, modules, cells);
    }

    /// <summary>Ara rapor Tablo 2 varsayilani: modul basina 2 NTC (merkez ve kenar).</summary>
    public IReadOnlyList<NtcPlacement> DefaultNtcPlacements()
    {
        var list = new List<NtcPlacement>(Modules.Count * 2);
        foreach (var mod in Modules)
        {
            var centerRow = (mod.SeriesCount - 1) / 2;
            var centerCol = (mod.ParallelCount - 1) / 2;
            list.Add(new NtcPlacement($"M{mod.Index + 1}-M", $"M{mod.Index + 1} Merkez", mod.Index, centerRow, centerCol));
            list.Add(new NtcPlacement($"M{mod.Index + 1}-K", $"M{mod.Index + 1} Kenar", mod.Index, 0, 0));
        }

        return list;
    }

    /// <summary>Yanlis yerlesim deneyi: modul basina 2 NTC ama ikisi de dis kenarda (merkez kor nokta).</summary>
    public IReadOnlyList<NtcPlacement> EdgeOnlyNtcPlacements()
    {
        var list = new List<NtcPlacement>(Modules.Count * 2);
        foreach (var mod in Modules)
        {
            list.Add(new NtcPlacement($"M{mod.Index + 1}-M", $"M{mod.Index + 1} Kenar-2", mod.Index, mod.SeriesCount - 1, mod.ParallelCount - 1));
            list.Add(new NtcPlacement($"M{mod.Index + 1}-K", $"M{mod.Index + 1} Kenar-1", mod.Index, 0, 0));
        }

        return list;
    }

    public int ToCellIndex(NtcPlacement placement)
    {
        if (placement.ModuleIndex < 0 || placement.ModuleIndex >= Modules.Count)
        {
            throw new InvalidParameterException($"NTC '{placement.Id}': gecersiz modul indeksi {placement.ModuleIndex}.");
        }

        var mod = Modules[placement.ModuleIndex];
        if (placement.LocalRow < 0 || placement.LocalRow >= mod.SeriesCount)
        {
            throw new InvalidParameterException($"NTC '{placement.Id}': gecersiz satir {placement.LocalRow} (modul M{mod.Index + 1}: 0..{mod.SeriesCount - 1}).");
        }

        if (placement.ParallelCol < 0 || placement.ParallelCol >= mod.ParallelCount)
        {
            throw new InvalidParameterException($"NTC '{placement.Id}': gecersiz paralel sutun {placement.ParallelCol} (0..{mod.ParallelCount - 1}).");
        }

        return mod.FirstCellIndex + (placement.LocalRow * mod.ParallelCount) + placement.ParallelCol;
    }

    /// <summary>NTC listesini dogrular ve her biri icin hucre indeksini dondurur.</summary>
    public int[] ValidatePlacements(IReadOnlyList<NtcPlacement> placements)
    {
        if (placements.Count == 0)
        {
            throw new InvalidParameterException("En az bir NTC sensoru tanimli olmali.");
        }

        if (placements.Count > MaxNtcCount)
        {
            throw new InvalidParameterException($"En fazla {MaxNtcCount} NTC desteklenir ({placements.Count} verildi).");
        }

        var indices = new int[placements.Count];
        for (var i = 0; i < placements.Count; i++)
        {
            indices[i] = ToCellIndex(placements[i]);
        }

        return indices;
    }

    public PackLayout ToLayoutDto(PackDefinition pack)
    {
        var p = pack.Parameters;
        return new PackLayout(
            TotalCells,
            SeriesCount,
            ParallelCount,
            (int)Math.Round(p.Value(ParameterNames.NtcPerModuleMin)),
            p.Value(ParameterNames.ChargeTempMin_C),
            p.Value(ParameterNames.ChargeTempMax_C),
            p.Value(ParameterNames.DischargeTempMax_C),
            Modules,
            DefaultNtcPlacements(),
            EdgeOnlyNtcPlacements(),
            new PackThermalAssumptions(
                p.Value(ParameterNames.CellThermalCap_JperK),
                p.Value(ParameterNames.CellToCellConductance_WperK),
                p.Value(ParameterNames.AmbientBaseConductance_WperK),
                p.Value(ParameterNames.AmbientEdgeConductance_WperK),
                p.Value(ParameterNames.CellThermalExtraResistance_Ohm),
                p.Value(ParameterNames.NtcTimeConstant_s),
                "Lab varsayimi: 2B hucre isil agi, tasinim katsayilari, polarizasyon/bara isi direnci ve NTC zaman sabiti ara raporda yoktur."));
    }

    private static List<int> PartitionSeries(int series)
    {
        // Ara rapor Tablo 1: 35S = 4 x 8S + 1 x 3S.
        var result = new List<int>();
        var remaining = series;
        while (remaining > 0)
        {
            var chunk = Math.Min(8, remaining);
            result.Add(chunk);
            remaining -= chunk;
        }

        return result;
    }
}
