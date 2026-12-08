using Bms.Contracts;

namespace Bms.Sil;

/// <summary>SIL sanal ADC varsayilanlari.</summary>
public static class SilDefaults
{
    /// <summary>
    /// 8 kHz: ara rapor (Sinir kosullari, "8 kHz ve uzerinde"). 2 A tepe genlik, 3,3 V gercek besleme
    /// ve 0,5 LSB gurultu egitim varsayimidir; arac olcumuyle degistirilecek.
    /// </summary>
    public static SilOptions Options { get; } = new(RippleAmp_A: 2.0, RippleHz: 8000, Vdda_V: 3.3, NoiseLsb: 0.5, Seed: 1);

    public static void Validate(SilOptions o)
    {
        if (!double.IsFinite(o.RippleAmp_A) || o.RippleAmp_A < 0 || o.RippleAmp_A > 50)
        {
            throw new ArgumentException("Dalgalanma genligi 0-50 A olmali.");
        }

        if (!double.IsFinite(o.RippleHz) || o.RippleHz < 0 || o.RippleHz > 100_000)
        {
            throw new ArgumentException("Dalgalanma frekansi 0-100 kHz olmali.");
        }

        if (!double.IsFinite(o.Vdda_V) || o.Vdda_V < 2.9 || o.Vdda_V > 3.6)
        {
            throw new ArgumentException("VDDA 2,9-3,6 V olmali.");
        }

        if (!double.IsFinite(o.NoiseLsb) || o.NoiseLsb < 0 || o.NoiseLsb > 20)
        {
            throw new ArgumentException("Gurultu 0-20 LSB olmali.");
        }
    }
}
