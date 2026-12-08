using Bms.Core.Thermal;

namespace Bms.Core.Simulation;

/// <summary>
/// Bir simulasyon kosusunun tanimi. Ayni senaryo ve ayni tohum her zaman ayni sonucu uretir.
/// </summary>
/// <param name="Name">Senaryo adi.</param>
/// <param name="Dt_s">Sabit adim.</param>
/// <param name="Profile">Paket akim profili.</param>
/// <param name="InitialSoc">Her seri grubun baslangic SOC'si.</param>
/// <param name="Seed">Rastgele surecler icin tohum (Faz 1a'da gurultu yok; alan sozlesme icin ayrildi).</param>
/// <param name="OutputEvery">Kac adimda bir cerceve yazilacagi.</param>
/// <param name="Thermal">Termal kosullar (lab varsayimi). Null ise 25 C ortam, tekduze hucre.</param>
public sealed record Scenario(
    string Name,
    double Dt_s,
    CurrentProfile Profile,
    double InitialSoc,
    int Seed = 0,
    int OutputEvery = 1,
    ThermalScenarioProfile? Thermal = null);
