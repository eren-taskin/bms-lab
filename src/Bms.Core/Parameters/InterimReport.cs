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
    public const string Table2 = "Ara rapor (30.11.2026), Tablo 2";
    public const string VoltageSection = "Ara rapor (30.11.2026), Paket gerilimi olcumu";
    public const string CurrentSection = "Ara rapor (30.11.2026), Paket akimi olcumu";
    public const string Purpose = "Ara rapor (30.11.2026), Calismanin amac ve onemi";
    public const string Embedded = "Ara rapor (30.11.2026), Gomulu yazilim ve olcum altyapisi";
    public const string WorkPackage12 = "Ara rapor (30.11.2026), IP12 FreeRTOS gorev yapisi";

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
        Doc(ParameterNames.IsoAmpInputMax_V, 2.0, "V", VoltageSection, "AMC3311 giris araligi 0-2 V"),
        Doc(ParameterNames.CurrentOffset_V, 1.65, "V", CurrentSection, "Sifir akim; VDDA 47 kOhm / 47 kOhm bolucu + tampon"),
        Doc(ParameterNames.CellOvTrip_V, 4.22, "V", Table2, "OV 4,20 V, koruma esigi 4,22 V"),
        Doc(ParameterNames.CellUvTrip_V, 2.50, "V", Table2),
        Doc(ParameterNames.MeasurementPeriod_s, 0.010, "s", Table2),
        Doc(ParameterNames.ProtectionPeriod_s, 0.020, "s", Table2),
        Doc(ParameterNames.FaultToSafeMax_s, 0.100, "s", Table2, "Hata algilamadan guvenli duruma"),
        Doc(ParameterNames.CellAccuracyTarget_V, 0.005, "V", Table2, "Hucre gerilimi <= +-5 mV"),
        Doc(ParameterNames.CurrentAccuracyTarget_Fraction, 0.01, "1", Table2, "Paket akimi <= %1 (+-122 A tam olcek)"),
        Doc(ParameterNames.AdcSampleRate_Hz, 272_700, "Hz", Embedded, "Timer tetiklemeli, yaklasik 272,7 kSPS; akim kanali ~48 kHz bant genisligi"),
        Doc(ParameterNames.AdcBlockSamples, 2727, "1", Embedded, "Yaklasik 10 ms'lik DMA blogu"),
        Doc(ParameterNames.SocPeriod_s, 0.100, "s", WorkPackage12),
        Doc(ParameterNames.CanPeriod_s, 0.100, "s", WorkPackage12),
        Doc(ParameterNames.BalancePeriod_s, 1.0, "s", WorkPackage12, "Dengeleme/kayit gorevi"),
        Doc(ParameterNames.ChargeTempMin_C, 0.0, "C", Table2, "Sarj sicaklik araligi: 0-45 C"),
        Doc(ParameterNames.ChargeTempMax_C, 45.0, "C", Table2, "Sarj sicaklik araligi: 0-45 C"),
        Doc(ParameterNames.DischargeTempMax_C, 60.0, "C", Table2, "Desarj ust sicaklik siniri: <= 60 C"),
        Doc(ParameterNames.ModuleCount, 5, "1", Table1, "4 x 8S8P + 1 x 3S8P (5 slave karti)"),
        Doc(ParameterNames.NtcPerModuleMin, 2, "1", Table2, "Modul basina en az 2 NTC (merkez ve kenar)"),
    ];

    private static ParameterValue Doc(string name, double value, string unit, string source, string? note = null) =>
        new(name, value, unit, ParameterProvenance.Document, source, note);
}
