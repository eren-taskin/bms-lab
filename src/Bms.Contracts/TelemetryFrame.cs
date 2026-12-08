namespace Bms.Contracts;

/// <summary>
/// Tek bir telemetri cercevesi. Gercek (model) degerleri her zaman vardir; olcum zinciri
/// ve koruma durumu SIM kosularinda doludur, eski (0.1.0) kayitlarda null'dur.
/// Akim isareti: + desarj, - sarj (laboratuvar kurali).
/// </summary>
[TsExport]
public sealed record TelemetryFrame(
    string SchemaVersion,
    Guid SessionId,
    DataSource Source,
    long Seq,
    double T_s,
    double PackVoltage_V,
    double PackCurrent_A,
    double PackSoc,
    IReadOnlyList<double> GroupVoltages_V,
    MeasuredValues? Measured = null,
    ProtectionStatus? Protection = null,
    FirmwareValues? Firmware = null,
    ThermalValues? Thermal = null);

/// <summary>
/// Master kartin ADC'sinin gordugu degerler (ara rapor olcum zinciri). Kod ham ADC degeri,
/// _V/_A alanlari koddan geri hesaplanan tahmin. Saturated: kanal sinira dayandi.
/// </summary>
[TsExport]
public sealed record MeasuredValues(
    double SampledAt_s,
    double PackVoltage_V,
    int VoltageCode,
    bool VoltageSaturated,
    double PackCurrent_A,
    int CurrentCode,
    bool CurrentSaturated);

/// <summary>Yazilim korumasi hatasi.</summary>
[TsExport]
public enum ProtectionFault
{
    None,
    CellOv,
    CellUv,
    ChargeOc,
    ChargeOt,
    ChargeUt,
    DischargeOt,
}

/// <summary>
/// Yazilim korumasinin durumu. ConditionAt_s: gercek degerin esigi ilk astigi an;
/// TripAt_s: korumanin kontaktoru actigi an. Fark algilama gecikmesidir.
/// </summary>
[TsExport]
public sealed record ProtectionStatus(
    bool Enabled,
    bool ContactorClosed,
    ProtectionFault Fault,
    double? ConditionAt_s,
    double? TripAt_s);

/// <summary>Firmware'in kendi durumu.</summary>
[TsExport]
public enum FirmwareState
{
    Init,
    Ready,
    Fault,
}

/// <summary>
/// SIL kosusunda kullanicinin firmware'inin hesapladigi degerler (bms_block_t ve SOC).
/// Measured alani da firmware'in gordugu ortalama akim ve gerilimi tasir.
/// </summary>
[TsExport]
public sealed record FirmwareValues(
    FirmwareState State,
    long BlockSeq,
    double CurrentMin_A,
    double CurrentMax_A,
    double CurrentRippleRms_A,
    double Soc);
