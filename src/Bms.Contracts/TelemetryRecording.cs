namespace Bms.Contracts;

/// <summary>
/// Tek bir oturumun telemetri kaydi. Kipler ve oturumlar bir kayitta karismaz;
/// sira numarasi ardisik ve zaman artan olmalidir (gereksinim DATA-003).
/// </summary>
public sealed class TelemetryRecording
{
    private readonly List<TelemetryFrame> frames = [];

    public TelemetryRecording(Guid sessionId, DataSource source)
    {
        SessionId = sessionId;
        Source = source;
    }

    public Guid SessionId { get; }

    public DataSource Source { get; }

    public IReadOnlyList<TelemetryFrame> Frames => frames;

    /// <summary>
    /// Okunabilen eski surumdeki cerceveyi guncel surume tasir. Yalniz surum etiketi degisir;
    /// eski cercevede olmayan alanlar null kalir.
    /// </summary>
    public static TelemetryFrame UpgradeToCurrent(TelemetryFrame frame) =>
        frame.SchemaVersion == SchemaInfo.Version
            ? frame
            : SchemaInfo.ReadableOlderVersions.Contains(frame.SchemaVersion)
                ? frame with { SchemaVersion = SchemaInfo.Version }
                : throw new InvalidOperationException($"Okunamayan sozlesme surumu: {frame.SchemaVersion}.");

    public void Append(TelemetryFrame frame)
    {
        if (frame.SchemaVersion != SchemaInfo.Version)
        {
            throw new InvalidOperationException(
                $"Sozlesme surumu uyusmuyor: kayit {SchemaInfo.Version}, cerceve {frame.SchemaVersion}.");
        }

        if (frame.Source != Source)
        {
            throw new InvalidOperationException(
                $"Kipler karistirilamaz: kayit {Source}, cerceve {frame.Source}.");
        }

        if (frame.SessionId != SessionId)
        {
            throw new InvalidOperationException("Cerceve baska bir oturuma ait.");
        }

        if (frames.Count > 0)
        {
            var last = frames[^1];
            if (frame.Seq != last.Seq + 1)
            {
                throw new InvalidOperationException($"Sira numarasi ardisik degil: {last.Seq} -> {frame.Seq}.");
            }

            if (frame.T_s <= last.T_s)
            {
                throw new InvalidOperationException($"Zaman artmiyor: {last.T_s} -> {frame.T_s}.");
            }
        }

        frames.Add(frame);
    }
}
