namespace Bms.Contracts;

/// <summary>
/// Kosu icin olcum zinciri ve koruma ayarlari. Varsayilanlar ara rapordadir
/// (GET /api/bms/defaults); kullanicinin degistirdigi deger DesignProposal etiketi alir.
/// </summary>
[TsExport]
public sealed record BmsSettings(
    double DividerBottom_Ohm,
    double CellOvTrip_V,
    double CellUvTrip_V,
    double ChargeOcTrip_A,
    double MeasurementPeriod_s,
    double ProtectionPeriod_s,
    bool ProtectionEnabled);

/// <summary>Bir ayar kumesi icin olcum zincirinin hesaplanmis ozellikleri.</summary>
[TsExport]
public sealed record MeasurementChainSummary(
    double DividerRatio,
    double IsoAmpInputMax_V,
    double PackFullScale_V,
    double AdcLsb_V,
    double PackLsb_V,
    double CellLsb_V,
    double CellAccuracyTarget_V,
    double CurrentOffset_V,
    double CurrentSensitivity_VperA,
    double CurrentLsb_A,
    double CurrentRange_A,
    double CurrentAccuracyTarget_A,
    IReadOnlyList<VoltagePoint> VoltageTable);

/// <summary>Paket gerilimine karsilik ADC girisi (ara rapor Tablo 5 bicimi).</summary>
[TsExport]
public sealed record VoltagePoint(string Label, double Pack_V, double Adc_V, bool Saturated);
