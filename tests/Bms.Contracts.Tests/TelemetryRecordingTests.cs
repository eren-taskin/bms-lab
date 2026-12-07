using Bms.Contracts;

namespace Bms.Contracts.Tests;

public class TelemetryRecordingTests
{
    private static readonly Guid Session = Guid.NewGuid();

    private static TelemetryFrame Frame(long seq, double t, DataSource source = DataSource.Sim, string? schema = null, Guid? session = null) =>
        new(schema ?? SchemaInfo.Version, session ?? Session, source, seq, t, 126, 0, 0.5, [3.6]);

    [Fact]
    [Trait("Req", "DATA-003")]
    public void Append_RejectsFrameFromAnotherMode()
    {
        var rec = new TelemetryRecording(Session, DataSource.Sim);
        rec.Append(Frame(0, 0));

        Assert.Throws<InvalidOperationException>(() => rec.Append(Frame(1, 1, DataSource.Meas)));
    }

    [Fact]
    [Trait("Req", "DATA-003")]
    public void Append_RejectsOtherSchemaVersion()
    {
        var rec = new TelemetryRecording(Session, DataSource.Sim);

        Assert.Throws<InvalidOperationException>(() => rec.Append(Frame(0, 0, schema: "9.9.9")));
    }

    [Fact]
    [Trait("Req", "DATA-003")]
    public void Append_RejectsGapInSequenceAndNonIncreasingTime()
    {
        var rec = new TelemetryRecording(Session, DataSource.Sim);
        rec.Append(Frame(0, 0));

        Assert.Throws<InvalidOperationException>(() => rec.Append(Frame(2, 1)));
        Assert.Throws<InvalidOperationException>(() => rec.Append(Frame(1, 0)));
    }

    [Fact]
    [Trait("Req", "DATA-003")]
    public void Append_RejectsOtherSession()
    {
        var rec = new TelemetryRecording(Session, DataSource.Sim);

        Assert.Throws<InvalidOperationException>(() => rec.Append(Frame(0, 0, session: Guid.NewGuid())));
    }
}
