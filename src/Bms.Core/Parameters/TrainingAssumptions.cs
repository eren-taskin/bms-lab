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
