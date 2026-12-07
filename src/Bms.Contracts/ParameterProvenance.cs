namespace Bms.Contracts;

/// <summary>
/// Bir parametrenin nereden geldigi. Uygulama her parametreyi bu etiketle gosterir;
/// egitim varsayimlari belgeyle kesinlesmis degerlerle karistirilmaz.
/// </summary>
[TsExport]
public enum ParameterProvenance
{
    /// <summary>Guncel teknik belgeden (ara rapor) alinan deger.</summary>
    Document,

    /// <summary>Belgede onerilen ama kesinlesmemis tasarim degeri.</summary>
    DesignProposal,

    /// <summary>Hicbir belgede olmayan, deney icin secilmis egitim varsayimi.</summary>
    TrainingAssumption,

    /// <summary>Donanim uzerinde olculmus deger.</summary>
    Measured,

    /// <summary>Olcum verisine uydurularak bulunmus deger.</summary>
    Fitted,
}
