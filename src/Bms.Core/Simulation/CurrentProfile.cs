namespace Bms.Core.Simulation;

/// <summary>Sabit akimli bolumlerden olusan paket akim profili. Pozitif = desarj.</summary>
public sealed record CurrentSegment(double Duration_s, double Current_A);

public sealed class CurrentProfile
{
    private readonly CurrentSegment[] segments;

    public CurrentProfile(IEnumerable<CurrentSegment> segments)
    {
        this.segments = [.. segments];
        if (this.segments.Length == 0 || this.segments.Any(s => s.Duration_s <= 0 || !double.IsFinite(s.Current_A)))
        {
            throw new ArgumentException("Profil en az bir bolum ve pozitif sureler ister.", nameof(segments));
        }

        Duration_s = this.segments.Sum(s => s.Duration_s);
    }

    public double Duration_s { get; }

    public IReadOnlyList<CurrentSegment> Segments => segments;

    public static CurrentProfile Constant(double current_A, double duration_s) =>
        new([new CurrentSegment(duration_s, current_A)]);

    /// <summary>t aninda gecerli akim; profil sonunda 0 A.</summary>
    public double At(double t_s)
    {
        var start = 0.0;
        foreach (var s in segments)
        {
            if (t_s < start + s.Duration_s)
            {
                return s.Current_A;
            }

            start += s.Duration_s;
        }

        return 0.0;
    }
}
