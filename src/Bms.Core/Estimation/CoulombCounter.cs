namespace Bms.Core.Estimation;

/// <summary>
/// Coulomb sayimi: SOC[k+1] = SOC[k] - I * dt / (3600 * Q_Ah), [0, 1] araligina sinirli.
/// I pozitif = desarj. Akim olcum ofseti ve baslangic hatasi zamanla birikir.
/// </summary>
public sealed class CoulombCounter
{
    public const string Equation = @"SOC_{k+1} = SOC_k - \frac{I_k \, \Delta t}{3600 \, Q_{Ah}}";

    private readonly double capacity_As;

    public CoulombCounter(double capacity_Ah, double initialSoc)
    {
        if (capacity_Ah <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(capacity_Ah), "Kapasite pozitif olmali.");
        }

        if (initialSoc is < 0 or > 1)
        {
            throw new ArgumentOutOfRangeException(nameof(initialSoc), "Baslangic SOC 0 ile 1 arasinda olmali.");
        }

        capacity_As = capacity_Ah * 3600.0;
        Soc = initialSoc;
    }

    public double Soc { get; private set; }

    public void Step(double current_A, double dt_s)
    {
        Soc = Math.Clamp(Soc - (current_A * dt_s / capacity_As), 0.0, 1.0);
    }
}
