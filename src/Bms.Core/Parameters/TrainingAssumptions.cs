using Bms.Contracts;

namespace Bms.Core.Parameters;

/// <summary>
/// Hicbir guncel belgede olmayan, ilk modeller icin secilmis egitim varsayimlari.
/// P30B'ye uydurulmus degerler degildir; parametre tanimlama deneyleriyle degistirilecektir.
/// </summary>
public static class TrainingAssumptions
{
    public static IReadOnlyList<ParameterValue> Parameters { get; } =
    [
        new(
            ParameterNames.CellR0_Ohm,
            0.0085,
            "Ohm",
            ParameterProvenance.TrainingAssumption,
            "Simscape paket modeli (03.12.2026), R0 tablosu",
            "Modeldeki degerin kaynagi belirsiz; P30B olcumu degil"),
        new(
            ParameterNames.CellThermalCap_JperK,
            45.0,
            "J/K",
            ParameterProvenance.TrainingAssumption,
            "Lab varsayimi (18650 tipik isil sigasi ~45 g x 1000 J/kgK)",
            "Ara raporda ve Simscape modelinde termal parametre yok; deneyle dogrulanmali"),
        new(
            ParameterNames.CellToCellConductance_WperK,
            0.18,
            "W/K",
            ParameterProvenance.TrainingAssumption,
            "Lab varsayimi (bara ve tutucu uzerinden hucreler arasi yanal isil iletkenlik)",
            "Modul mekanigi kesinlesince olcumle guncellenmeli"),
        new(
            ParameterNames.AmbientBaseConductance_WperK,
            0.035,
            "W/K",
            ParameterProvenance.TrainingAssumption,
            "Lab varsayimi (ic hucre ust/alt yuzey tasinimi)",
            "Sogutma kanali raporda tanimsiz"),
        new(
            ParameterNames.AmbientEdgeConductance_WperK,
            0.22,
            "W/K",
            ParameterProvenance.TrainingAssumption,
            "Lab varsayimi (modul kenar yuzeyinden ortama ek tasinim)",
            "Kenar hucrelerin merkeze gore daha hizli sogumasini modeller"),
        new(
            ParameterNames.CellThermalExtraResistance_Ohm,
            0.0165,
            "Ohm",
            ParameterProvenance.TrainingAssumption,
            "Lab varsayimi (polarizasyon + punta/bara temas isi direnci)",
            "Yalniz termal isi uretiminde kullanilir; elektriksel R0 modelini degistirmez"),
        new(
            ParameterNames.NtcTimeConstant_s,
            1.5,
            "s",
            ParameterProvenance.TrainingAssumption,
            "Lab varsayimi (NTC termal macun ve govde isil zaman sabiti)",
            "Sensor montajina baglidir"),
    ];

    /// <summary>
    /// Egitim amacli OCV egrisi: rapordaki 2,5 V ve 4,2 V sinirlari arasinda dogrusal.
    /// Gercek P30B egrisi dogrusal degildir; HPPC/OCV testiyle degistirilecek.
    /// </summary>
    public static Bms.Core.OcvCurve LinearOcv { get; } = new(
        [0.0, 1.0],
        [2.5, 4.2],
        ParameterProvenance.TrainingAssumption,
        "Ara rapordaki 2,5 V / 4,2 V sinirlari arasinda dogrusal varsayim");
}
