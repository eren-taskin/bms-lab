namespace Bms.Core.Models;

/// <summary>
/// Rint esdeger devresi, bir seri grup (Np paralel hucre) icin:
///   V_grup = OCV(SOC) - (I_paket / Np) * R0
/// I_paket pozitif = desarj. Gecici rejim (RC) ve sicaklik etkisi yoktur.
/// </summary>
public sealed class RintGroupModel(OcvCurve ocv, double cellR0_Ohm, int parallel)
{
    public const string Equation = @"V_{grup} = OCV(SOC) - \frac{I_{paket}}{N_p} R_0";

    public double TerminalVoltage(double stateOfCharge, double packCurrent_A) =>
        ocv.Evaluate(stateOfCharge) - (packCurrent_A / parallel * cellR0_Ohm);
}
