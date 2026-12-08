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
        new(
            "sarj-ov",
            "Şarj sonunda aşırı gerilim",
            "%95 SOC'den 60 A şarj. Grup gerilimi 4,22 V'a ulaşınca yazılım koruması kontaktörü açmalı.",
            new Scenario(
                "sarj-ov",
                Dt_s: 0.01,
                new CurrentProfile([new(2, 0), new(58, -60)]),
                InitialSoc: 0.95,
                OutputEvery: 5)),
        new(
            "sarj-asiri-akim",
            "Şarjda aşırı akım",
            "%50 SOC'de 5 s dinlenme, ardından 80 A şarj. 72 A şarj sınırı aşılınca koruma açmalı.",
            new Scenario(
                "sarj-asiri-akim",
                Dt_s: 0.01,
                new CurrentProfile([new(5, 0), new(10, -80)]),
                InitialSoc: 0.5,
                OutputEvery: 5)),
        new(
            "derin-desarj-uv",
            "Derin deşarjda düşük gerilim",
            "%8 SOC'den 72 A deşarj. Grup gerilimi 2,50 V'a inince koruma açmalı.",
            new Scenario(
                "derin-desarj-uv",
                Dt_s: 0.01,
                new CurrentProfile([new(2, 0), new(58, 72)]),
                InitialSoc: 0.08,
                OutputEvery: 5)),
    ];

    public static ScenarioPreset? Find(string id) => Presets.FirstOrDefault(p => p.Id == id);
}
