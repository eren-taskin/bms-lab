namespace Bms.Contracts;

/// <summary>
/// Kaynagi etiketlenmis tek bir parametre. Birim SI ya da adinda yazili birimdir.
/// </summary>
/// <param name="Name">Parametre adi, birim sonekiyle (ornek: "CellCapacity_Ah").</param>
/// <param name="Value">Sayisal deger.</param>
/// <param name="Unit">Birim (ornek: "Ah", "V", "Ohm").</param>
/// <param name="Provenance">Degerin nereden geldigi.</param>
/// <param name="SourceRef">Kaynak yeri (ornek: "Ara rapor, Tablo 1"). Bos olamaz.</param>
/// <param name="Note">Istege bagli aciklama.</param>
[TsExport]
public sealed record ParameterValue(
    string Name,
    double Value,
    string Unit,
    ParameterProvenance Provenance,
    string SourceRef,
    string? Note = null)
{
    /// <summary>Parametrenin etiketlerinin eksiksiz oldugunu dogrular.</summary>
    /// <exception cref="InvalidParameterException">Ad, birim ya da kaynak yeri bossa veya deger sonlu degilse.</exception>
    public void Validate()
    {
        if (string.IsNullOrWhiteSpace(Name))
        {
            throw new InvalidParameterException("Parametre adi bos olamaz.");
        }

        if (string.IsNullOrWhiteSpace(Unit))
        {
            throw new InvalidParameterException($"{Name}: birim bos olamaz.");
        }

        if (string.IsNullOrWhiteSpace(SourceRef))
        {
            throw new InvalidParameterException($"{Name}: kaynak yeri (SourceRef) bos olamaz.");
        }

        if (!Enum.IsDefined(Provenance))
        {
            throw new InvalidParameterException($"{Name}: gecersiz kaynak etiketi {(int)Provenance}.");
        }

        if (!double.IsFinite(Value))
        {
            throw new InvalidParameterException($"{Name}: deger sonlu olmali.");
        }
    }
}

/// <summary>Kaynak etiketi eksik ya da gecersiz parametre.</summary>
public sealed class InvalidParameterException(string message) : Exception(message);
