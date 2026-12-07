using Bms.Contracts;

namespace Bms.Core;

/// <summary>
/// Parca parca dogrusal OCV(SOC) egrisi. SOC araligi disinda uc degerlere sabitlenir.
/// </summary>
public sealed class OcvCurve
{
    private readonly double[] soc;
    private readonly double[] voltage;

    public OcvCurve(IReadOnlyList<double> soc, IReadOnlyList<double> voltage, ParameterProvenance provenance, string sourceRef)
    {
        if (soc.Count < 2 || soc.Count != voltage.Count)
        {
            throw new InvalidParameterException("OCV tablosu en az iki nokta ve esit uzunlukta SOC/gerilim dizisi ister.");
        }

        for (var i = 1; i < soc.Count; i++)
        {
            if (soc[i] <= soc[i - 1])
            {
                throw new InvalidParameterException("OCV tablosunda SOC kesin artan olmali.");
            }
        }

        if (string.IsNullOrWhiteSpace(sourceRef))
        {
            throw new InvalidParameterException("OCV tablosu kaynak yeri ister.");
        }

        this.soc = [.. soc];
        this.voltage = [.. voltage];
        Provenance = provenance;
        SourceRef = sourceRef;
    }

    public ParameterProvenance Provenance { get; }

    public IReadOnlyList<double> Soc => soc;

    public IReadOnlyList<double> Voltage_V => voltage;

    public string SourceRef { get; }

    public double Evaluate(double stateOfCharge)
    {
        if (stateOfCharge <= soc[0])
        {
            return voltage[0];
        }

        if (stateOfCharge >= soc[^1])
        {
            return voltage[^1];
        }

        var i = Array.BinarySearch(soc, stateOfCharge);
        if (i >= 0)
        {
            return voltage[i];
        }

        var hi = ~i;
        var lo = hi - 1;
        var w = (stateOfCharge - soc[lo]) / (soc[hi] - soc[lo]);
        return voltage[lo] + (w * (voltage[hi] - voltage[lo]));
    }
}
