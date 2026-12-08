using Bms.Core.Thermal;

namespace Bms.Core.Simulation;

/// <summary>Hazir senaryo tanimi. Akim degerleri egitim amacli secilmistir; arac olcumu degildir.</summary>
public sealed record ScenarioPreset(string Id, string Name, string Description, Scenario Scenario);

/// <summary>Arayuzde secilebilen hazir senaryolar (Faz 1b + Faz 2c termal deneyleri).</summary>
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
        new(
            "desarj-ot",
            "Yüksek yükte ısınma — deşarj OT (60 °C)",
            "Sıcak pakette (51 °C başlangıç, 36 °C ortam) 90 A deşarj, 90 s. M2 merkezinde yerel yüksek direnç (lab varsayımı). Merkez NTC ile 60 °C hızla algılanır; NTC kenara taşınırsa geç algılama/kör nokta görünür.",
            new Scenario(
                "desarj-ot",
                Dt_s: 0.01,
                CurrentProfile.Constant(90, 90),
                InitialSoc: 0.85,
                OutputEvery: 5,
                Thermal: new ThermalScenarioProfile(
                    InitialTemp_C: 51.0,
                    AmbientTemp_C: 36.0,
                    HotSpotModule: 1,
                    HotSpotRow: 3,
                    HotSpotCol: 3,
                    HotSpotResistanceMultiplier: 3.5))),
        new(
            "sarj-ot",
            "Sıcak pakette hızlı şarj — şarj OT (45 °C)",
            "40 °C pakette 68 A şarj (72 A sınırının altında), 90 s. M2 merkezinde yerel ısınma (lab varsayımı). Tablo 2 şarj üst sınırı 45 °C; yanlış NTC yerleşiminde aşırı ısınma gizlenir.",
            new Scenario(
                "sarj-ot",
                Dt_s: 0.01,
                CurrentProfile.Constant(-68, 90),
                InitialSoc: 0.30,
                OutputEvery: 5,
                Thermal: new ThermalScenarioProfile(
                    InitialTemp_C: 40.0,
                    AmbientTemp_C: 30.0,
                    HotSpotModule: 1,
                    HotSpotRow: 3,
                    HotSpotCol: 3,
                    HotSpotResistanceMultiplier: 3.8))),
        new(
            "soguk-sarj-ut",
            "Soğuk pakette şarj — şarj UT (0 °C altı)",
            "−2 °C pakette 1 s dinlenme ardından 24 A şarj. Tablo 2 şarj alt sınırı 0 °C; lityum kaplamasını önlemek için koruma kontaktörü açmalı.",
            new Scenario(
                "soguk-sarj-ut",
                Dt_s: 0.01,
                new CurrentProfile([new(1, 0), new(14, -24)]),
                InitialSoc: 0.50,
                OutputEvery: 5,
                Thermal: new ThermalScenarioProfile(
                    InitialTemp_C: -2.0,
                    AmbientTemp_C: -5.0))),
    ];

    public static ScenarioPreset? Find(string id) => Presets.FirstOrDefault(p => p.Id == id);
}
