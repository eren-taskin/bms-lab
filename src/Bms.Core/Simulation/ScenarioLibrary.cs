namespace Bms.Core.Simulation;

/// <summary>Hazir senaryo tanimi. Akim degerleri egitim amacli secilmistir; arac olcumu degildir.</summary>
public sealed record ScenarioPreset(string Id, string Name, string Description, Scenario Scenario);

/// <summary>Arayuzde secilebilen hazir senaryolar (Faz 1b).</summary>
public static class ScenarioLibrary
{
    public static IReadOnlyList<ScenarioPreset> Presets { get; } =
    [
        new(
            "surus-sarj",
            "Sürüş, ani yük ve şarj",
            "20 A sürüş, 80 A ani yük, 36 A şarj, dinlenme. Toplam 60 s. Eğitim profili, araç ölçümü değildir.",
            new Scenario(
                "surus-sarj",
                Dt_s: 0.01,
                new CurrentProfile([new(20, 20), new(5, 80), new(20, -36), new(15, 0)]),
                InitialSoc: 0.65,
                OutputEvery: 5)),
        new(
            "sabit-1c",
            "Sabit 1C deşarj",
            "24 A (1C) sabit deşarj, 120 s.",
            new Scenario(
                "sabit-1c",
                Dt_s: 0.01,
                CurrentProfile.Constant(24, 120),
                InitialSoc: 1.0,
                OutputEvery: 5)),
    ];

    public static ScenarioPreset? Find(string id) => Presets.FirstOrDefault(p => p.Id == id);
}
