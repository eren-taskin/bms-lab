namespace Bms.Contracts;

/// <summary>Arayuze sunulan hazir senaryo ozeti.</summary>
[TsExport]
public sealed record ScenarioSummary(string Id, string Name, string Description, double Duration_s, double Dt_s, double FramePeriod_s);

/// <summary>
/// Canli kosu istegi. Speed = 1 gercek zaman, 10 on kat hizli; 0 bekleme olmadan
/// en hizli akis (testler icin). Settings null ise ara rapordaki degerler kullanilir.
/// </summary>
[TsExport]
public sealed record RunRequest(string PresetId, double Speed, BmsSettings? Settings = null);
