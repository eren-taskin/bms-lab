using Bms.Contracts;

namespace Bms.Core.Control;

/// <summary>
/// Simulatorun her adimda kontrolcuye verdigi gozlem. Akim isareti + desarj.
/// </summary>
/// <param name="T_s">Adim ani.</param>
/// <param name="Dt_s">Adim suresi.</param>
/// <param name="LastIntervalCurrent_A">Son adim boyunca akan akim (SIL'de ADC blogu bundan uretilir).</param>
/// <param name="Current_A">Kontaktor su anki durumunda kalirsa bu anda akan akim.</param>
/// <param name="PackVoltage_V">Paket uc gerilimi.</param>
/// <param name="GroupVoltages_V">Seri grup gerilimleri (slave kartlarin olcecegi degerler).</param>
/// <param name="NtcTemperatures_C">Fiziksel NTC sensorlerinin olctugu sicakliklar (C). Gercek hucre sicakliklari degildir.</param>
public sealed record ControllerObservation(
    double T_s,
    double Dt_s,
    double LastIntervalCurrent_A,
    double Current_A,
    double PackVoltage_V,
    IReadOnlyList<double> GroupVoltages_V,
    IReadOnlyList<double>? NtcTemperatures_C = null);

/// <summary>Kontrolcunun karari ve gozlemlenebilir ic durumu.</summary>
public sealed record ControllerDecision(
    bool ContactorClosed,
    MeasuredValues? Measured,
    bool ProtectionEnabled,
    ProtectionFault Fault,
    double? TripAt_s,
    FirmwareValues? Firmware = null);

/// <summary>
/// Kontaktoru yoneten taraf: C# referansi (SIM) ya da kullanicinin firmware'i (SIL).
/// </summary>
public interface IBmsController : IDisposable
{
    DataSource Source { get; }

    /// <summary>Kosu basinda kontaktor kapali mi.</summary>
    bool InitialContactorClosed { get; }

    ControllerDecision Step(ControllerObservation observation);
}
