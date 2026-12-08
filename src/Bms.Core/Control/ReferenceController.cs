using Bms.Contracts;
using Bms.Core.Protection;
using Bms.Core.Simulation;

namespace Bms.Core.Control;

/// <summary>
/// C# referans kontrolcu: olcum zinciri ornegi her olcum periyodunda, yazilim korumasi her koruma
/// periyodunda. Grup gerilimi ideal okunur (hucre olcum entegresi raporda secilmedi).
/// </summary>
public sealed class ReferenceController : IBmsController
{
    private readonly BmsConfiguration config;
    private readonly SoftwareProtection protection;
    private readonly int measureEvery;
    private readonly int protectEvery;
    private MeasuredValues? measured;
    private long step;

    public ReferenceController(BmsConfiguration config, double dt_s)
    {
        this.config = config;
        protection = new SoftwareProtection(config.Limits, config.Settings.ProtectionEnabled);
        measureEvery = BmsConfiguration.StepsPer(config.Settings.MeasurementPeriod_s, dt_s, "Olcum periyodu");
        protectEvery = BmsConfiguration.StepsPer(config.Settings.ProtectionPeriod_s, dt_s, "Koruma periyodu");
    }

    public DataSource Source => DataSource.Sim;

    public bool InitialContactorClosed => true;

    public ControllerDecision Step(ControllerObservation o)
    {
        var k = step++;
        if (k % measureEvery == 0)
        {
            measured = config.Chain.Sample(o.T_s, o.PackVoltage_V, o.Current_A);
        }

        if (k % protectEvery == 0 && measured is not null && protection.ContactorClosed)
        {
            double? ntcMax = o.NtcTemperatures_C is { Count: > 0 } ? o.NtcTemperatures_C.Max() : null;
            double? ntcMin = o.NtcTemperatures_C is { Count: > 0 } ? o.NtcTemperatures_C.Min() : null;
            protection.Evaluate(o.T_s, o.GroupVoltages_V.Max(), o.GroupVoltages_V.Min(), measured.PackCurrent_A, ntcMax, ntcMin);
        }

        return new ControllerDecision(protection.ContactorClosed, measured, protection.Enabled, protection.Fault, protection.TripAt_s);
    }

    public void Dispose()
    {
    }
}
