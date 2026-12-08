using Bms.Contracts;

namespace Bms.Core.Protection;

/// <summary>Yazilim korumasinin esikleri. Varsayilanlar ara rapor Tablo 2 ve Tablo 1'dedir.</summary>
public sealed record ProtectionLimits(double CellOv_V, double CellUv_V, double ChargeOc_A);

/// <summary>
/// Master kartin yazilim korumasi: her koruma periyodunda en yuksek/en dusuk grup gerilimi
/// ve olculen paket akimi esiklerle karsilastirilir. Ilk hata kontaktoru acar ve kilitlenir;
/// geri donus yalniz kullanici sifirlamasiyla olur (laboratuvar karari, raporda tanimli degil).
/// Sigorta gibi donanimsal koruma bu sinifta degildir.
/// </summary>
public sealed class SoftwareProtection(ProtectionLimits limits, bool enabled)
{
    public bool Enabled => enabled;

    public ProtectionFault Fault { get; private set; } = ProtectionFault.None;

    public bool ContactorClosed => Fault == ProtectionFault.None;

    public double? TripAt_s { get; private set; }

    /// <summary>Akim isareti + desarj; sarj akimi = -I.</summary>
    public static ProtectionFault Check(ProtectionLimits limits, double maxCell_V, double minCell_V, double current_A)
    {
        if (maxCell_V >= limits.CellOv_V)
        {
            return ProtectionFault.CellOv;
        }

        if (minCell_V <= limits.CellUv_V)
        {
            return ProtectionFault.CellUv;
        }

        return -current_A > limits.ChargeOc_A ? ProtectionFault.ChargeOc : ProtectionFault.None;
    }

    public void Evaluate(double t_s, double maxCell_V, double minCell_V, double measuredCurrent_A)
    {
        if (!enabled || Fault != ProtectionFault.None)
        {
            return;
        }

        var fault = Check(limits, maxCell_V, minCell_V, measuredCurrent_A);
        if (fault != ProtectionFault.None)
        {
            Fault = fault;
            TripAt_s = t_s;
        }
    }
}
