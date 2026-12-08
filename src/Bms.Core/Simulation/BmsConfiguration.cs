using System.Globalization;
using Bms.Contracts;
using Bms.Core.Measurement;
using Bms.Core.Parameters;
using Bms.Core.Protection;

namespace Bms.Core.Simulation;

/// <summary>
/// Bir kosunun olcum zinciri ve koruma ayarlari. Ara rapordan farkli her ayar, parametre
/// kumesinde DesignProposal etiketiyle ("kullanici denemesi") yer alir.
/// </summary>
public sealed class BmsConfiguration
{
    public const string UserTrialSource = "Laboratuvar: kullanici denemesi";

    private BmsConfiguration(PackDefinition pack, BmsSettings settings)
    {
        Pack = pack;
        Settings = settings;
        Chain = new MeasurementChain(pack);
        Limits = new ProtectionLimits(
            settings.CellOvTrip_V,
            settings.CellUvTrip_V,
            settings.ChargeOcTrip_A,
            pack.Parameters.Value(ParameterNames.ChargeTempMin_C),
            pack.Parameters.Value(ParameterNames.ChargeTempMax_C),
            pack.Parameters.Value(ParameterNames.DischargeTempMax_C));
    }

    public PackDefinition Pack { get; }

    public BmsSettings Settings { get; }

    public MeasurementChain Chain { get; }

    public ProtectionLimits Limits { get; }

    public static BmsSettings DefaultSettings(PackDefinition pack)
    {
        var p = pack.Parameters;
        return new BmsSettings(
            p.Value(ParameterNames.DividerBottom_Ohm),
            p.Value(ParameterNames.CellOvTrip_V),
            p.Value(ParameterNames.CellUvTrip_V),
            p.Value(ParameterNames.ChargeCurrentMax_A),
            p.Value(ParameterNames.MeasurementPeriod_s),
            p.Value(ParameterNames.ProtectionPeriod_s),
            ProtectionEnabled: true);
    }

    public static BmsConfiguration Default() => Create(PackDefinition.Default(), null);

    /// <summary>Ayarlari dogrular ve uygular. Gecersiz ayar <see cref="InvalidParameterException"/> atar.</summary>
    public static BmsConfiguration Create(PackDefinition basePack, BmsSettings? settings)
    {
        var defaults = DefaultSettings(basePack);
        var s = settings ?? defaults;
        Validate(s);

        var overrides = new Dictionary<string, double>(StringComparer.Ordinal)
        {
            [ParameterNames.DividerBottom_Ohm] = s.DividerBottom_Ohm,
            [ParameterNames.CellOvTrip_V] = s.CellOvTrip_V,
            [ParameterNames.CellUvTrip_V] = s.CellUvTrip_V,
            [ParameterNames.ChargeCurrentMax_A] = s.ChargeOcTrip_A,
            [ParameterNames.MeasurementPeriod_s] = s.MeasurementPeriod_s,
            [ParameterNames.ProtectionPeriod_s] = s.ProtectionPeriod_s,
        };

        var parameters = basePack.Parameters.All.Select(p =>
            overrides.TryGetValue(p.Name, out var v) && v != p.Value
                ? p with
                {
                    Value = v,
                    Provenance = ParameterProvenance.DesignProposal,
                    SourceRef = UserTrialSource,
                    Note = string.Create(CultureInfo.InvariantCulture, $"Rapordaki deger {p.Value:R} {p.Unit} ({p.SourceRef})"),
                }
                : p);

        return new BmsConfiguration(new PackDefinition(new ParameterSet(parameters)), s);
    }

    private static void Validate(BmsSettings s)
    {
        static void Require(bool ok, string message)
        {
            if (!ok)
            {
                throw new InvalidParameterException(message);
            }
        }

        Require(double.IsFinite(s.DividerBottom_Ohm) && s.DividerBottom_Ohm > 0, "Bolucu alt direnci pozitif olmali.");
        Require(double.IsFinite(s.CellOvTrip_V) && double.IsFinite(s.CellUvTrip_V) && s.CellUvTrip_V > 0 && s.CellUvTrip_V < s.CellOvTrip_V,
            "UV esigi pozitif ve OV esiginden kucuk olmali.");
        Require(double.IsFinite(s.ChargeOcTrip_A) && s.ChargeOcTrip_A > 0, "Sarj akimi esigi pozitif olmali.");
        Require(double.IsFinite(s.MeasurementPeriod_s) && s.MeasurementPeriod_s > 0, "Olcum periyodu pozitif olmali.");
        Require(double.IsFinite(s.ProtectionPeriod_s) && s.ProtectionPeriod_s > 0, "Koruma periyodu pozitif olmali.");
    }

    /// <summary>Periyodun simulasyon adiminin tam kati oldugunu dogrular ve adim sayisini dondurur.</summary>
    public static int StepsPer(double period_s, double dt_s, string name)
    {
        var n = Math.Round(period_s / dt_s);
        if (n < 1 || Math.Abs((n * dt_s) - period_s) > 1e-9)
        {
            throw new InvalidParameterException(
                string.Create(CultureInfo.InvariantCulture, $"{name} ({period_s:R} s) simulasyon adiminin ({dt_s:R} s) tam kati olmali."));
        }

        return (int)n;
    }
}
