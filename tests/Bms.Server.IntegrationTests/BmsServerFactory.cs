using Bms.Contracts;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.DependencyInjection;

namespace Bms.Server.IntegrationTests;

/// <summary>
/// Sunucuyu gecici bir deney gunluguyle baslatir; testler kullanicinin gercek gunlugune
/// asla yazmaz. Ayni <see cref="DatabasePath"/> ile ikinci bir fabrika "yeniden acilis"tir.
/// </summary>
public sealed class BmsServerFactory : WebApplicationFactory<Program>
{
    private readonly bool ownsDirectory;

    public BmsServerFactory()
        : this(Path.Combine(Path.GetTempPath(), "bms-server-" + Guid.NewGuid().ToString("N"), "journal.db"), ownsDirectory: true)
    {
    }

    private BmsServerFactory(string databasePath, bool ownsDirectory)
    {
        DatabasePath = databasePath;
        this.ownsDirectory = ownsDirectory;
    }

    public string DatabasePath { get; }

    /// <summary>Ayni gunluk dosyasini kullanan yeni bir sunucu.</summary>
    public BmsServerFactory Reopen() => new(DatabasePath, ownsDirectory: false);

    public HubConnection ConnectHub() =>
        new HubConnectionBuilder()
            .WithUrl(new Uri(Server.BaseAddress, SimulationHub.Path.TrimStart('/')), o =>
            {
                o.Transports = HttpTransportType.LongPolling;
                o.HttpMessageHandlerFactory = _ => Server.CreateHandler();
            })
            .AddJsonProtocol(o => ContractJson.Configure(o.PayloadSerializerOptions))
            .Build();

    protected override void ConfigureWebHost(IWebHostBuilder builder) =>
        builder.UseSetting(StoragePaths.ConfigKey, DatabasePath);

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        SqliteConnection.ClearAllPools();
        var dir = Path.GetDirectoryName(DatabasePath)!;
        if (disposing && ownsDirectory && Directory.Exists(dir))
        {
            Directory.Delete(dir, recursive: true);
        }
    }
}
