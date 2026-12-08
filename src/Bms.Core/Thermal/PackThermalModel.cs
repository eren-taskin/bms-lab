using Bms.Contracts;
using Bms.Core.Parameters;

namespace Bms.Core.Thermal;

/// <summary>
/// Bir senaryonun termal kosullari (lab varsayimi).
/// Sicak nokta parametreleri (ornegin gevsek punta/yuksek ic direnc) yalniz termal egitim
/// senaryolarinda kullanilir; elektriksel Rint gerilim modelini degistirmez.
/// </summary>
public sealed record ThermalScenarioProfile(
    double InitialTemp_C = 25.0,
    double AmbientTemp_C = 25.0,
    int? HotSpotModule = null,
    int HotSpotRow = 3,
    int HotSpotCol = 3,
    double HotSpotResistanceMultiplier = 1.0);

/// <summary>
/// 280 hucrelik 2B isil ag modeli ve fiziksel NTC sensor dinamigi (lab varsayimi).
/// Her hucrede: I_hucre^2 * R_termal isi uretimi, modul ici 4-komsu yanal iletim ve
/// kenar/ic yuzeyden ortama tasinim. Kontrolcuye yalniz NTC olcumleri gider; gercek en sicak
/// hucre ile NTC farki kor nokta analizinde raporlanir (SIM-008, PHY-002).
/// </summary>
public sealed class PackThermalModel
{
    private const double InnerModuleEdgeShielding = 0.78;

    private readonly PackTopology topology;
    private readonly double parallel;
    private readonly double cellCap_JperK;
    private readonly double cellToCell_WperK;
    private readonly double ntcTau_s;
    private readonly double ambient_C;
    private readonly double[] cellResistance_Ohm;
    private readonly double[] cellAmbientG_WperK;
    private readonly int[] ntcCellIndices;
    private readonly double[] cellTemps;
    private readonly double[] nextTemps;
    private readonly double[] ntcTemps;

    public PackThermalModel(
        PackDefinition pack,
        PackTopology topology,
        IReadOnlyList<NtcPlacement> ntcPlacements,
        ThermalScenarioProfile? profile = null)
    {
        this.topology = topology;
        parallel = pack.Parallel;
        var p = pack.Parameters;
        cellCap_JperK = p.Value(ParameterNames.CellThermalCap_JperK);
        cellToCell_WperK = p.Value(ParameterNames.CellToCellConductance_WperK);
        var ambientBase = p.Value(ParameterNames.AmbientBaseConductance_WperK);
        var ambientEdge = p.Value(ParameterNames.AmbientEdgeConductance_WperK);
        var baseThermalR = p.Value(ParameterNames.CellR0_Ohm) + p.Value(ParameterNames.CellThermalExtraResistance_Ohm);
        ntcTau_s = p.Value(ParameterNames.NtcTimeConstant_s);

        var prof = profile ?? new ThermalScenarioProfile();
        ambient_C = prof.AmbientTemp_C;
        ntcCellIndices = topology.ValidatePlacements(ntcPlacements);

        var n = topology.TotalCells;
        cellResistance_Ohm = new double[n];
        cellAmbientG_WperK = new double[n];
        cellTemps = new double[n];
        nextTemps = new double[n];
        ntcTemps = new double[ntcCellIndices.Length];

        var modCount = topology.Modules.Count;
        for (var i = 0; i < n; i++)
        {
            var c = topology.Cells[i];
            cellTemps[i] = prof.InitialTemp_C;

            // Orta moduller (M2..M4) dis modullere gore daha az kenar hava akisi gorur (lab varsayimi).
            var isInnerModule = modCount >= 3 && c.ModuleIndex > 0 && c.ModuleIndex < modCount - 1;
            var edgeFactor = isInnerModule ? InnerModuleEdgeShielding : 1.0;
            cellAmbientG_WperK[i] = ambientBase + (c.ExposedEdges * ambientEdge * edgeFactor);

            var rMult = 1.0;
            if (prof.HotSpotModule == c.ModuleIndex && prof.HotSpotResistanceMultiplier > 1.0)
            {
                var dist = Math.Abs(c.LocalRow - prof.HotSpotRow) + Math.Abs(c.ParallelCol - prof.HotSpotCol);
                if (dist == 0)
                {
                    rMult = prof.HotSpotResistanceMultiplier;
                }
                else if (dist == 1)
                {
                    rMult = 1.0 + ((prof.HotSpotResistanceMultiplier - 1.0) * 0.35);
                }
            }

            cellResistance_Ohm[i] = baseThermalR * rMult;
        }

        Array.Fill(ntcTemps, prof.InitialTemp_C);
        RecomputeExtremes();
    }

    public double TrueMax_C { get; private set; }

    public double TrueMin_C { get; private set; }

    public int HottestCellIndex { get; private set; }

    public double NtcMax_C { get; private set; }

    public double NtcMin_C { get; private set; }

    public IReadOnlyList<double> CurrentNtcTemperatures_C => ntcTemps;

    public void Step(double packCurrent_A, double dt_s)
    {
        var iCell = packCurrent_A / parallel;
        var iCellSq = iCell * iCell;
        var invCap = dt_s / cellCap_JperK;

        foreach (var mod in topology.Modules)
        {
            var rows = mod.SeriesCount;
            var cols = mod.ParallelCount;
            var baseIdx = mod.FirstCellIndex;

            for (var r = 0; r < rows; r++)
            {
                var rowStart = baseIdx + (r * cols);
                for (var c = 0; c < cols; c++)
                {
                    var idx = rowStart + c;
                    var t = cellTemps[idx];

                    var neighborSum = 0.0;
                    if (r > 0) neighborSum += cellTemps[idx - cols] - t;
                    if (r + 1 < rows) neighborSum += cellTemps[idx + cols] - t;
                    if (c > 0) neighborSum += cellTemps[idx - 1] - t;
                    if (c + 1 < cols) neighborSum += cellTemps[idx + 1] - t;

                    var qGen = iCellSq * cellResistance_Ohm[idx];
                    var qCond = cellToCell_WperK * neighborSum;
                    var qAmb = cellAmbientG_WperK[idx] * (ambient_C - t);

                    nextTemps[idx] = t + (invCap * (qGen + qCond + qAmb));
                }
            }
        }

        Array.Copy(nextTemps, cellTemps, cellTemps.Length);

        var alpha = ntcTau_s > 0 ? Math.Min(1.0, dt_s / ntcTau_s) : 1.0;
        for (var k = 0; k < ntcCellIndices.Length; k++)
        {
            var target = cellTemps[ntcCellIndices[k]];
            ntcTemps[k] += alpha * (target - ntcTemps[k]);
        }

        RecomputeExtremes();
    }

    public ThermalValues Snapshot()
    {
        var cellsRounded = new double[cellTemps.Length];
        for (var i = 0; i < cellTemps.Length; i++)
        {
            cellsRounded[i] = Math.Round(cellTemps[i], 2);
        }

        var ntcCopy = new double[ntcTemps.Length];
        for (var i = 0; i < ntcTemps.Length; i++)
        {
            ntcCopy[i] = Math.Round(ntcTemps[i], 3);
        }

        return new ThermalValues(
            Math.Round(TrueMax_C, 3),
            Math.Round(TrueMin_C, 3),
            HottestCellIndex,
            Math.Round(NtcMax_C, 3),
            Math.Round(NtcMin_C, 3),
            Math.Round(TrueMax_C - NtcMax_C, 3),
            ntcCopy,
            cellsRounded);
    }

    private void RecomputeExtremes()
    {
        var maxT = cellTemps[0];
        var minT = cellTemps[0];
        var hotIdx = 0;
        for (var i = 1; i < cellTemps.Length; i++)
        {
            var t = cellTemps[i];
            if (t > maxT)
            {
                maxT = t;
                hotIdx = i;
            }

            if (t < minT)
            {
                minT = t;
            }
        }

        TrueMax_C = maxT;
        TrueMin_C = minT;
        HottestCellIndex = hotIdx;

        var ntcMax = ntcTemps[0];
        var ntcMin = ntcTemps[0];
        for (var i = 1; i < ntcTemps.Length; i++)
        {
            if (ntcTemps[i] > ntcMax) ntcMax = ntcTemps[i];
            if (ntcTemps[i] < ntcMin) ntcMin = ntcTemps[i];
        }

        NtcMax_C = ntcMax;
        NtcMin_C = ntcMin;
    }
}
