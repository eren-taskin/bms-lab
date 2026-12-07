using Bms.Contracts;

namespace Bms.Contracts.Tests;

public class ParameterSetTests
{
    [Fact]
    [Trait("Req", "DATA-001")]
    public void FromJson_RejectsParameterWithoutProvenance()
    {
        const string json = """[{ "name": "CellR0_Ohm", "value": 0.0085, "unit": "Ohm", "sourceRef": "x" }]""";

        var ex = Assert.Throws<InvalidParameterException>(() => ParameterSet.FromJson(json));
        Assert.Contains("provenance", ex.Message);
    }

    [Fact]
    [Trait("Req", "DATA-001")]
    public void FromJson_RejectsParameterWithoutSourceRef()
    {
        const string json = """[{ "name": "CellR0_Ohm", "value": 0.0085, "unit": "Ohm", "provenance": "TrainingAssumption" }]""";

        Assert.Throws<InvalidParameterException>(() => ParameterSet.FromJson(json));
    }

    [Fact]
    [Trait("Req", "DATA-001")]
    public void FromJson_RejectsUnknownProvenance()
    {
        const string json = """[{ "name": "A", "value": 1, "unit": "V", "provenance": "Guess", "sourceRef": "x" }]""";

        Assert.Throws<InvalidParameterException>(() => ParameterSet.FromJson(json));
    }

    [Fact]
    [Trait("Req", "DATA-001")]
    public void Json_RoundTripKeepsProvenance()
    {
        var set = new ParameterSet(
        [
            new ParameterValue("CellCapacity_Ah", 3.0, "Ah", ParameterProvenance.Document, "Ara rapor, Tablo 1"),
            new ParameterValue("CellR0_Ohm", 0.0085, "Ohm", ParameterProvenance.TrainingAssumption, "Simscape modeli"),
        ]);

        var back = ParameterSet.FromJson(set.ToJson());

        Assert.Equal(ParameterProvenance.Document, back["CellCapacity_Ah"].Provenance);
        Assert.Equal(ParameterProvenance.TrainingAssumption, back["CellR0_Ohm"].Provenance);
        Assert.Equal(0.0085, back.Value("CellR0_Ohm"));
    }

    [Fact]
    [Trait("Req", "DATA-001")]
    public void Constructor_RejectsDuplicateNames()
    {
        var p = new ParameterValue("A", 1, "V", ParameterProvenance.Document, "x");

        Assert.Throws<InvalidParameterException>(() => new ParameterSet([p, p]));
    }
}
