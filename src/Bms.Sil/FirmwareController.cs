using System.Diagnostics;
using System.Globalization;
using System.Text;
using Bms.Contracts;
using Bms.Core.Control;
using Bms.Core.Measurement;

namespace Bms.Sil;

/// <summary>Firmware calisirken olusan hata (cokme, zaman asimi, protokol).</summary>
public sealed class FirmwareRuntimeException(string message) : Exception(message);

/// <summary>
/// Derlenmis firmware'i alt surec olarak calistirir ve her simulasyon adiminda bir satirla
/// konusur (firmware/sil/sil_main.c). Kontaktoru firmware yonetir: kapali dongu SIL.
/// </summary>
public sealed class FirmwareController : IBmsController
{
    public const int MaxConsoleLines = 2000;

    private static readonly TimeSpan StepTimeout = TimeSpan.FromSeconds(2);

    private readonly Process process;
    private readonly MeasurementChain chain;
    private readonly double blockDuration_s;
    private readonly List<string> console = [];
    private readonly List<FirmwareTask> tasks = [];

    public FirmwareController(string executable, double initialSoc, SilOptions options, MeasurementChain chain)
    {
        this.chain = chain;
        var psi = new ProcessStartInfo(executable)
        {
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            StandardOutputEncoding = Encoding.UTF8,
        };
        process = Process.Start(psi) ?? throw new FirmwareRuntimeException("Firmware baslatilamadi.");
        process.ErrorDataReceived += (_, e) =>
        {
            if (e.Data is not null)
            {
                Log("[stderr] " + e.Data);
            }
        };
        process.BeginErrorReadLine();

        var ready = ReadProtocol("READY");
        var count = int.Parse(ready[0], CultureInfo.InvariantCulture);
        for (var i = 0; i < count; i++)
        {
            var t = ReadProtocol("TASK");
            tasks.Add(new FirmwareTask(t[0], int.Parse(t[1], CultureInfo.InvariantCulture), int.Parse(t[2], CultureInfo.InvariantCulture)));
        }

        Send(string.Create(
            CultureInfo.InvariantCulture,
            $"INIT {initialSoc:R} {options.RippleAmp_A:R} {options.RippleHz:R} {options.Vdda_V:R} {options.NoiseLsb:R} {options.Seed}"));
        blockDuration_s = double.Parse(ReadProtocol("INITOK")[0], CultureInfo.InvariantCulture) / 1000.0;
    }

    public DataSource Source => DataSource.Sil;

    public bool InitialContactorClosed => false;

    public IReadOnlyList<string> Console
    {
        get
        {
            lock (console)
            {
                return [.. console];
            }
        }
    }

    public IReadOnlyList<FirmwareTask> Tasks => tasks;

    public ControllerDecision Step(ControllerObservation o)
    {
        var tMs = (long)Math.Round(o.T_s * 1000);
        var sb = new StringBuilder(96 + (o.GroupVoltages_V.Count * 20));
        sb.Append(CultureInfo.InvariantCulture, $"STEP {tMs} {o.LastIntervalCurrent_A:R} {o.PackVoltage_V:R}");
        foreach (var v in o.GroupVoltages_V)
        {
            sb.Append(CultureInfo.InvariantCulture, $" {v:R}");
        }

        if (o.NtcTemperatures_C is { Count: > 0 } ntc)
        {
            sb.Append(CultureInfo.InvariantCulture, $" {ntc.Count}");
            foreach (var t in ntc)
            {
                sb.Append(CultureInfo.InvariantCulture, $" {t:R}");
            }
        }

        Send(sb.ToString());
        var f = ReadProtocol("OUT");
        double D(int i) => double.Parse(f[i], CultureInfo.InvariantCulture);
        int I(int i) => int.Parse(f[i], CultureInfo.InvariantCulture);

        var contactor = I(1) == 1;
        var state = (FirmwareState)Math.Clamp(I(2), 0, 2);
        var fault = Enum.IsDefined((ProtectionFault)I(3)) ? (ProtectionFault)I(3) : ProtectionFault.None;
        var tripMs = D(4);
        var valid = I(5) == 1;
        var seq = long.Parse(f[14], CultureInfo.InvariantCulture);

        MeasuredValues? measured = null;
        if (valid)
        {
            // Doyum donanimin ozelligidir: gercek degerden zincir hesaplar.
            var hw = chain.Sample(o.T_s, o.PackVoltage_V, o.LastIntervalCurrent_A);
            measured = new MeasuredValues(
                seq * blockDuration_s,
                D(10),
                (int)Math.Round(D(12)),
                hw.VoltageSaturated,
                D(6),
                (int)Math.Round(D(11)),
                hw.CurrentSaturated);
        }

        var firmware = new FirmwareValues(state, seq, D(7), D(8), D(9), D(13));
        return new ControllerDecision(
            contactor,
            measured,
            ProtectionEnabled: true,
            fault,
            fault == ProtectionFault.None ? null : tripMs / 1000.0,
            firmware);
    }

    public void Dispose()
    {
        try
        {
            if (!process.HasExited)
            {
                process.StandardInput.WriteLine("END");
                process.StandardInput.Flush();
                if (!process.WaitForExit(500))
                {
                    process.Kill(entireProcessTree: true);
                }
            }
        }
        catch (Exception ex) when (ex is InvalidOperationException or IOException)
        {
        }
        finally
        {
            process.Dispose();
        }
    }

    private void Send(string line)
    {
        try
        {
            process.StandardInput.WriteLine(line);
            process.StandardInput.Flush();
        }
        catch (IOException)
        {
            throw Crashed();
        }
    }

    /// <summary>"@@BMS {kind} ..." satirina kadar okur; diger satirlar konsola gider.</summary>
    private string[] ReadProtocol(string kind)
    {
        while (true)
        {
            string? line;
            try
            {
                var read = process.StandardOutput.ReadLineAsync();
                if (!read.Wait(StepTimeout))
                {
                    throw new FirmwareRuntimeException(
                        $"Firmware {StepTimeout.TotalSeconds:0} s icinde cevap vermedi. Sonsuz dongu ya da bekleyen bir cagri olabilir.");
                }

                line = read.Result;
            }
            catch (AggregateException)
            {
                throw Crashed();
            }

            if (line is null)
            {
                throw Crashed();
            }

            if (!line.StartsWith("@@BMS ", StringComparison.Ordinal))
            {
                Log(line);
                continue;
            }

            var parts = line[6..].Split(' ', StringSplitOptions.RemoveEmptyEntries);
            if (parts.Length > 0 && parts[0] == "ERROR")
            {
                throw new FirmwareRuntimeException("SIL duzenegi: " + string.Join(' ', parts[1..]));
            }

            if (parts.Length > 0 && parts[0] == kind)
            {
                return parts[1..];
            }

            Log(line);
        }
    }

    private FirmwareRuntimeException Crashed()
    {
        process.WaitForExit(1000);
        var code = process.HasExited ? process.ExitCode : (int?)null;
        var hint = code switch
        {
            139 or -11 or 134 or -6 => " (bellek hatasi ya da assert: dizi sinirini, isaretcileri kontrol et)",
            _ => string.Empty,
        };
        return new FirmwareRuntimeException($"Firmware beklenmedik sekilde sonlandi, cikis kodu {code?.ToString(CultureInfo.InvariantCulture) ?? "?"}{hint}.");
    }

    private void Log(string line)
    {
        lock (console)
        {
            if (console.Count < MaxConsoleLines)
            {
                console.Add(line);
            }
            else if (console.Count == MaxConsoleLines)
            {
                console.Add($"... konsol {MaxConsoleLines} satirda kesildi");
            }
        }
    }
}
