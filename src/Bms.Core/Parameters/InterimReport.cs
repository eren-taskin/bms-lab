using Bms.Contracts;

namespace Bms.Core.Parameters;

/// <summary>
/// KON 4901 ara raporundaki (30.11.2026) paket ve olcum zinciri degerleri.
/// Bu sinif yalnizca belgede yazan degerleri tasir; belgede olmayan model
/// parametreleri <see cref="TrainingAssumptions"/> icindedir.
/// </summary>
public static class InterimReport
{
    public const string Table1 = "Ara rapor (30.11.2026), Tablo 1";
    public const string VoltageSection = "Ara rapor (30.11.2026), Paket gerilimi olcumu";
    public const string CurrentSection = "Ara rapor (30.11.2026), Paket akimi olcumu";
    public const string Purpose = "Ara rapor (30.11.2026), Calismanin amac ve onemi";

    public static IReadOnlyList<ParameterValue> Parameters { get; } =
    [
        Doc(ParameterNames.CellCapacity_Ah, 3.0, "Ah", Table1, "Molicel P30B"),
        Doc(ParameterNames.CellNominal_V, 3.6, "V", Table1),
        Doc(ParameterNames.CellMax_V, 4.2, "V", Purpose, "Uretici sarj gerilimi"),
        Doc(ParameterNames.CellMin_V, 2.5, "V", Purpose, "Uretici desarj kesme gerilimi"),
        Doc(ParameterNames.SeriesCount, 35, "1", Table1),
        Doc(ParameterNames.ParallelCount, 8, "1", Table1),
        Doc(ParameterNames.ChargeCurrentMax_A, 72, "A", Table1, "8P x 9 A; ust sinir, anlik sinir BMS tarafindan azaltilir"),
        Doc(ParameterNames.FuseRating_A, 100, "A", Table1),
        Doc(ParameterNames.DcLinkCapacitance_F, 270e-6, "F", "Ara rapor (30.11.2026), Tablo 9", "Motor surucusu"),
        Doc(ParameterNames.DividerTop_Ohm, 5e6, "Ohm", VoltageSection, "5 x 1 MOhm"),
        Doc(ParameterNames.DividerBottom_Ohm, 62e3, "Ohm", VoltageSection),
        Doc(ParameterNames.Shunt_Ohm, 0.33e-3, "Ohm", CurrentSection, "Dort uclu (Kelvin) sont"),
        Doc(ParameterNames.CurrentAmpGain, 41, "1", CurrentSection, "AMC3302"),
        Doc(ParameterNames.AdcReference_V, 3.3, "V", VoltageSection, "VDDA"),
        Doc(ParameterNames.AdcBits, 12, "1", VoltageSection),
    ];

    private static ParameterValue Doc(string name, double value, string unit, string source, string? note = null) =>
        new(name, value, unit, ParameterProvenance.Document, source, note);
}
