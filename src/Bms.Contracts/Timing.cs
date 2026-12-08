namespace Bms.Contracts;

/// <summary>
/// Zamanlama laboratuvarindaki bir FreeRTOS gorevi. Periyot ve oncelik firmware'in gorev
/// tablosundan (bms_tasks[]) gelir; Wcet_us ve LockHold_us kullanicinin girdisidir.
/// Oncelik: buyuk sayi = yuksek oncelik (FreeRTOS kurali).
/// </summary>
[TsExport]
public sealed record TimingTask(string Name, int Period_ms, int Priority, double Wcet_us, double LockHold_us);

/// <summary>
/// Gorevlerin hepsinden yuksek oncelikli bir kesme. Listedeki sira kesme onceligidir (ilk = en yuksek).
/// PublishesBlock: ADC DMA blok kesmesi; her bitisinde bir blok yayinlar.
/// </summary>
[TsExport]
public sealed record TimingIsr(string Name, double Period_us, double Wcet_us, bool PublishesBlock);

/// <summary>
/// Zamanlama analizi ve simulasyon istegi. Sureler mikrosaniye, periyotlar milisaniye.
/// CriticalSection_us: gorevlerin en uzun taskENTER_CRITICAL bolgesi (kesmeleri ve
/// gorev degisimini o sure boyunca geciktirir). BlockConsumer: ADC blogunu alan gorev.
/// </summary>
[TsExport]
public sealed record TimingRequest(
    IReadOnlyList<TimingTask> Tasks,
    IReadOnlyList<TimingIsr> Isrs,
    double CriticalSection_us,
    string BlockConsumer,
    double SimDuration_s,
    double WindowStart_ms,
    double WindowLength_ms);

/// <summary>Bir gorevin analiz (RTA) ve simulasyon sonucu. Response_us null: analiz yakinsamadi (asiri yuk).</summary>
[TsExport]
public sealed record TimingTaskResult(
    string Name,
    int Priority,
    int Period_ms,
    double Wcet_us,
    double Blocking_us,
    double? Response_us,
    bool Schedulable,
    double SimMaxResponse_us,
    int SimJobs,
    int SimDeadlineMisses);

/// <summary>Bir kesmenin analiz ve simulasyon sonucu. Termin: bir sonraki tetikten once bitmek.</summary>
[TsExport]
public sealed record TimingIsrResult(string Name, double Period_us, double Wcet_us, double? Response_us, bool Schedulable, double SimMaxResponse_us);

/// <summary>Gantt cizelgesinde bir calisma araligi.</summary>
[TsExport]
public sealed record ScheduleSegment(string Name, double Start_us, double End_us);

/// <summary>Gantt cizelgesindeki isaret turu.</summary>
[TsExport]
public enum ScheduleMarkKind
{
    Release,
    DeadlineMiss,
    BlockPublished,
    BlockTaken,
    BlockOverwritten,
}

/// <summary>Gantt cizelgesinde bir an.</summary>
[TsExport]
public sealed record ScheduleMark(string Name, double T_us, ScheduleMarkKind Kind);

/// <summary>
/// Zamanlama sonucu. Utilization: gorevler ve kesmeler dahil islemci kullanimi.
/// LiuLaylandBound: yalniz gorev sayisina gore RM yeterli kosulu. BlocksOverwritten: tuketici
/// gorev almadan uzerine yazilan ADC bloklari. OverwriteInterval_s: periyot farkindan beklenen aralik.
/// </summary>
[TsExport]
public sealed record TimingResult(
    double Utilization,
    double UtilizationTarget,
    double LiuLaylandBound,
    IReadOnlyList<TimingTaskResult> Tasks,
    IReadOnlyList<TimingIsrResult> Isrs,
    IReadOnlyList<ScheduleSegment> Segments,
    IReadOnlyList<ScheduleMark> Marks,
    double SimDuration_s,
    int BlocksPublished,
    int BlocksOverwritten,
    double? FirstOverwrite_ms,
    double? OverwriteInterval_s);

/// <summary>
/// Laboratuvarin acilis degerleri. TaskSource gorev tablosunun nereden okundugunu yazar
/// (kullanicinin firmware'i ya da derlenemediyse ara rapor). WcetMeasured her zaman false:
/// ornek sureler olculmus deger degildir.
/// </summary>
[TsExport]
public sealed record TimingDefaults(TimingRequest Request, string TaskSource, bool WcetMeasured, string Note);
