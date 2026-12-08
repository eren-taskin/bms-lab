namespace Bms.Core.Parameters;

/// <summary>Parametre adlari. Adlar birim sonekini tasir.</summary>
public static class ParameterNames
{
    public const string CellCapacity_Ah = "CellCapacity_Ah";
    public const string CellNominal_V = "CellNominal_V";
    public const string CellMax_V = "CellMax_V";
    public const string CellMin_V = "CellMin_V";
    public const string SeriesCount = "SeriesCount";
    public const string ParallelCount = "ParallelCount";
    public const string ChargeCurrentMax_A = "ChargeCurrentMax_A";
    public const string FuseRating_A = "FuseRating_A";
    public const string DcLinkCapacitance_F = "DcLinkCapacitance_F";
    public const string DividerTop_Ohm = "DividerTop_Ohm";
    public const string DividerBottom_Ohm = "DividerBottom_Ohm";
    public const string Shunt_Ohm = "Shunt_Ohm";
    public const string CurrentAmpGain = "CurrentAmpGain";
    public const string AdcReference_V = "AdcReference_V";
    public const string AdcBits = "AdcBits";
    public const string CellR0_Ohm = "CellR0_Ohm";
    public const string IsoAmpInputMax_V = "IsoAmpInputMax_V";
    public const string CurrentOffset_V = "CurrentOffset_V";
    public const string CellOvTrip_V = "CellOvTrip_V";
    public const string CellUvTrip_V = "CellUvTrip_V";
    public const string MeasurementPeriod_s = "MeasurementPeriod_s";
    public const string ProtectionPeriod_s = "ProtectionPeriod_s";
    public const string FaultToSafeMax_s = "FaultToSafeMax_s";
    public const string CellAccuracyTarget_V = "CellAccuracyTarget_V";
    public const string CurrentAccuracyTarget_Fraction = "CurrentAccuracyTarget_Fraction";
    public const string AdcSampleRate_Hz = "AdcSampleRate_Hz";
    public const string AdcBlockSamples = "AdcBlockSamples";
    public const string SocPeriod_s = "SocPeriod_s";
    public const string CanPeriod_s = "CanPeriod_s";
    public const string BalancePeriod_s = "BalancePeriod_s";
    public const string ChargeTempMin_C = "ChargeTempMin_C";
    public const string ChargeTempMax_C = "ChargeTempMax_C";
    public const string DischargeTempMax_C = "DischargeTempMax_C";
    public const string ModuleCount = "ModuleCount";
    public const string NtcPerModuleMin = "NtcPerModuleMin";
    public const string CellThermalCap_JperK = "CellThermalCap_JperK";
    public const string CellToCellConductance_WperK = "CellToCellConductance_WperK";
    public const string AmbientBaseConductance_WperK = "AmbientBaseConductance_WperK";
    public const string AmbientEdgeConductance_WperK = "AmbientEdgeConductance_WperK";
    public const string CellThermalExtraResistance_Ohm = "CellThermalExtraResistance_Ohm";
    public const string NtcTimeConstant_s = "NtcTimeConstant_s";
}
