using Bms.Contracts;
using Bms.Core.Parameters;

namespace Bms.Core.Measurement;

/// <summary>Ideal N bit ADC: kod = round(V / LSB), [0, 2^N - 1] araligina kirpilir.</summary>
public sealed class AdcConverter(int bits, double reference_V)
{
    public int MaxCode { get; } = (1 << bits) - 1;

    public double Lsb_V { get; } = reference_V / (1 << bits);

    public double Reference_V => reference_V;

    public int Code(double input_V) => (int)Math.Clamp(Math.Round(input_V / Lsb_V, MidpointRounding.AwayFromZero), 0, MaxCode);

    public double Volts(int code) => code * Lsb_V;
}

/// <summary>
/// Ara rapordaki master kart olcum zinciri:
/// paket gerilimi = 5 x 1 MOhm + 62 kOhm bolucu -> AMC3311 (0-2 V) -> ADC;
/// paket akimi = 0,33 mOhm sont x 41 (AMC3302) + 1,65 V -> ADC (Denklem 1).
/// </summary>
public sealed class MeasurementChain
{
    public const string VoltageEquation = @"V_{ADC} = \min\left(k\,V_{paket},\ 2\,\mathrm{V}\right),\quad k = \frac{R_{alt}}{R_{ust} + R_{alt}}";
    public const string CurrentEquation = @"V_{ADC} = 1{,}65\,\mathrm{V} + G\,R_{sont}\,I";

    private readonly PackDefinition pack;

    public MeasurementChain(PackDefinition pack)
    {
        this.pack = pack;
        var p = pack.Parameters;
        Adc = new AdcConverter((int)p.Value(ParameterNames.AdcBits), p.Value(ParameterNames.AdcReference_V));
        DividerRatio = pack.DividerRatio;
        IsoAmpInputMax_V = p.Value(ParameterNames.IsoAmpInputMax_V);
        CurrentOffset_V = p.Value(ParameterNames.CurrentOffset_V);
        CurrentSensitivity_VperA = pack.CurrentSensitivity_VperA;
    }

    public AdcConverter Adc { get; }

    public double DividerRatio { get; }

    public double IsoAmpInputMax_V { get; }

    public double CurrentOffset_V { get; }

    public double CurrentSensitivity_VperA { get; }

    public double PackFullScale_V => IsoAmpInputMax_V / DividerRatio;

    public double PackLsb_V => Adc.Lsb_V / DividerRatio;

    /// <summary>Akim kanalinin simetrik olcum araligi: ofsetin her iki yondeki payi.</summary>
    public double CurrentRange_A => Math.Min(CurrentOffset_V, Adc.Reference_V - CurrentOffset_V) / CurrentSensitivity_VperA;

    public double CurrentLsb_A => Adc.Lsb_V / CurrentSensitivity_VperA;

    public double VoltageAdcInput(double pack_V) => Math.Clamp(pack_V * DividerRatio, 0, IsoAmpInputMax_V);

    public double CurrentAdcInput(double current_A) =>
        Math.Clamp(CurrentOffset_V + (CurrentSensitivity_VperA * current_A), 0, Adc.Reference_V);

    public MeasuredValues Sample(double t_s, double pack_V, double current_A)
    {
        var vCode = Adc.Code(VoltageAdcInput(pack_V));
        var iCode = Adc.Code(CurrentAdcInput(current_A));
        return new MeasuredValues(
            t_s,
            Adc.Volts(vCode) / DividerRatio,
            vCode,
            pack_V * DividerRatio >= IsoAmpInputMax_V || vCode == Adc.MaxCode,
            (Adc.Volts(iCode) - CurrentOffset_V) / CurrentSensitivity_VperA,
            iCode,
            iCode == 0 || iCode == Adc.MaxCode);
    }

    /// <summary>Tablo 5 bicimi: bos, nominal ve dolu paket ile izolasyon yukseltecinin siniri.</summary>
    public MeasurementChainSummary Summary()
    {
        var p = pack.Parameters;
        var range = CurrentRange_A;
        return new MeasurementChainSummary(
            DividerRatio,
            IsoAmpInputMax_V,
            PackFullScale_V,
            Adc.Lsb_V,
            PackLsb_V,
            PackLsb_V / pack.Series,
            p.Value(ParameterNames.CellAccuracyTarget_V),
            CurrentOffset_V,
            CurrentSensitivity_VperA,
            CurrentLsb_A,
            range,
            p.Value(ParameterNames.CurrentAccuracyTarget_Fraction) * range,
            [
                Point("Paket boş", pack.PackMin_V),
                Point("Nominal", pack.PackNominal_V),
                Point("Paket dolu", pack.PackMax_V),
                Point("İzolasyon yükselteci sınırı", PackFullScale_V),
            ]);
    }

    private VoltagePoint Point(string label, double pack_V) =>
        new(label, pack_V, VoltageAdcInput(pack_V), pack_V * DividerRatio > IsoAmpInputMax_V + 1e-12);
}
