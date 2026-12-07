using Bms.Contracts;

namespace Bms.Core.Parameters;

/// <summary>Parametre kumesinden turetilen paket buyuklukleri.</summary>
public sealed class PackDefinition
{
    public PackDefinition(ParameterSet parameters)
    {
        Parameters = parameters;
        Series = ToCount(parameters.Value(ParameterNames.SeriesCount), ParameterNames.SeriesCount);
        Parallel = ToCount(parameters.Value(ParameterNames.ParallelCount), ParameterNames.ParallelCount);
    }

    /// <summary>Ara rapor degerleri + egitim varsayimlari.</summary>
    public static PackDefinition Default() =>
        new(new ParameterSet(InterimReport.Parameters.Concat(TrainingAssumptions.Parameters)));

    public ParameterSet Parameters { get; }

    public int Series { get; }

    public int Parallel { get; }

    public double GroupCapacity_Ah => Parallel * Parameters.Value(ParameterNames.CellCapacity_Ah);

    public double PackNominal_V => Series * Parameters.Value(ParameterNames.CellNominal_V);

    public double PackMax_V => Series * Parameters.Value(ParameterNames.CellMax_V);

    public double PackMin_V => Series * Parameters.Value(ParameterNames.CellMin_V);

    /// <summary>Paket gerilimi bolucu orani k = Rbottom / (Rtop + Rbottom).</summary>
    public double DividerRatio =>
        Parameters.Value(ParameterNames.DividerBottom_Ohm)
        / (Parameters.Value(ParameterNames.DividerTop_Ohm) + Parameters.Value(ParameterNames.DividerBottom_Ohm));

    /// <summary>Akim kanalinin ADC girisindeki egimi (V/A) = kazanc x sont.</summary>
    public double CurrentSensitivity_VperA =>
        Parameters.Value(ParameterNames.CurrentAmpGain) * Parameters.Value(ParameterNames.Shunt_Ohm);

    private static int ToCount(double value, string name)
    {
        if (value < 1 || value != Math.Floor(value))
        {
            throw new InvalidParameterException($"{name}: pozitif tam sayi olmali, {value} verildi.");
        }

        return (int)value;
    }
}
