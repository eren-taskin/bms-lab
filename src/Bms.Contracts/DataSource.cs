namespace Bms.Contracts;

/// <summary>
/// Bir verinin hangi calisma kipinden geldigi. Kipler bir deney kaydinda karistirilmaz.
/// </summary>
[TsExport]
public enum DataSource
{
    /// <summary>Saf simulasyon: batarya, olcum ve algoritma .NET'te.</summary>
    Sim,

    /// <summary>Islemcide algoritma testi: sanal batarya, algoritma NUCLEO uzerinde.</summary>
    Pil,

    /// <summary>Yazilim dongude: sanal batarya .NET'te, kullanicinin firmware C kodu bilgisayarda derlenip calisir.</summary>
    Sil,

    /// <summary>Gercek olcum: kartin ADC'si, uygulama yalnizca kaydeder.</summary>
    Meas,

    /// <summary>Kaydedilmis bir deneyin yeniden oynatilmasi.</summary>
    Replay,
}
