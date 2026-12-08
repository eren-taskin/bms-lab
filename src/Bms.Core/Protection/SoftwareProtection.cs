using Bms.Contracts;

namespace Bms.Core.Protection;

/// <summary>Yazilim korumasinin esikleri. Varsayilanlar ara rapor Tablo 2 ve Tablo 1'dedir.</summary>
public sealed record ProtectionLimits(
    double CellOv_V,
    double CellUv_V,
    double ChargeOc_A,
    double ChargeTempMin_C = 0.0,
    double ChargeTempMax_C = 45.0,
    double DischargeTempMax_C = 60.0);

/// <summary>
/// Master kartin yazilim korumasi: her koruma periyodunda en yuksek/en dusuk grup gerilimi,
/// olculen paket akimi ve fiziksel NTC sicakliklari esiklerle karsilastirilir. Ilk hata kontaktoru
/// acar ve kilitlenir; geri donus yalniz kullanici sifirlamasiyla olur (laboratuvar karari, raporda
/// tanimli degil). Sigorta gibi donanimsal koruma bu sinifta degildir.
/// </summary>
public sealed class SoftwareProtection(ProtectionLimits limits, bool enabled)
{
    /// <summary>Sarj yonunu gurultuden ayiran olu bant (A). 0,5 A, 60 mA akim LSB'sinin ~8 kati.</summary>
    public const double ChargeDetectDeadband_A = 0.5;

    public bool Enabled => enabled;

    public ProtectionFault Fault { get; private set; } = ProtectionFault.None;

    public bool ContactorClosed => Fault == ProtectionFault.None;

    public double? TripAt_s { get; private set; }

    /// <summary>Akim isareti + desarj; sarj akimi = -I. Sicaklik verilmezse yalniz V/I denetlenir.</summary>
    public static ProtectionFault Check(
        ProtectionLimits limits,
        double maxCell_V,
        double minCell_V,
        double current_A,
        double? maxTemp_C = null,
        double? minTemp_C = null)
    {
        if (maxCell_V >= limits.CellOv_V)
        {
            return ProtectionFault.CellOv;
        }

        if (minCell_V <= limits.CellUv_V)
        {
            return ProtectionFault.CellUv;
        }

        if (-current_A > limits.ChargeOc_A)
        {
            return ProtectionFault.ChargeOc;
        }

        if (maxTemp_C.HasValue && minTemp_C.HasValue)
        {
            var charging = current_A < -ChargeDetectDeadband_A;
            if (charging)
            {
                if (maxTemp_C.Value >= limits.ChargeTempMax_C)
                {
                    return ProtectionFault.ChargeOt;
                }

                if (minTemp_C.Value < limits.ChargeTempMin_C)
                {
                    return ProtectionFault.ChargeUt;
                }
            }
            else if (maxTemp_C.Value >= limits.DischargeTempMax_C)
            {
                return ProtectionFault.DischargeOt;
            }
        }

        return ProtectionFault.None;
    }

    public void Evaluate(
        double t_s,
        double maxCell_V,
        double minCell_V,
        double measuredCurrent_A,
        double? maxTemp_C = null,
        double? minTemp_C = null)
    {
        if (!enabled || Fault != ProtectionFault.None)
        {
            return;
        }

        var fault = Check(limits, maxCell_V, minCell_V, measuredCurrent_A, maxTemp_C, minTemp_C);
        if (fault != ProtectionFault.None)
        {
            Fault = fault;
            TripAt_s = t_s;
        }
    }
}
