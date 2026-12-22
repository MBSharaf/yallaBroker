using System.Net;
using System.Net.Sockets;

namespace Platform.Shared.Security;

/// <summary>
/// Stops a request to an address that a user typed from reaching our own network (SSRF). The check runs
/// on the resolved IP at connect time, so a domain name that points inside is refused as well.
/// </summary>
public static class PublicAddressGuard
{
    private static readonly IPNetwork[] InternalNetworks =
    [
        .. new[]
        {
            "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12",
            "192.0.0.0/24", "192.168.0.0/16", "198.18.0.0/15", "224.0.0.0/3",
            "::/127", "64:ff9b::/96", "64:ff9b:1::/48", "2002::/16", "fc00::/7", "fe80::/10", "fec0::/10", "ff00::/8",
        }.Select(IPNetwork.Parse),
    ];

    public static bool IsPublic(IPAddress address)
    {
        var target = address.IsIPv4MappedToIPv6 ? address.MapToIPv4() : address;
        return !InternalNetworks.Any(network => network.Contains(target));
    }

    /// <summary>A handler that connects to public addresses only and follows no redirects.</summary>
    /// <param name="allowLoopback">True in development, where the receiver runs on the same machine.</param>
    public static SocketsHttpHandler CreateHandler(bool allowLoopback) => new()
    {
        AllowAutoRedirect = false,
        UseProxy = false,
        ConnectCallback = async (context, cancellationToken) =>
        {
            var resolved = await Dns.GetHostAddressesAsync(context.DnsEndPoint.Host, cancellationToken);
            var allowed = resolved.Where(ip => IsPublic(ip) || (allowLoopback && IPAddress.IsLoopback(ip))).ToArray();
            if (allowed.Length == 0)
            {
                throw new HttpRequestException("The address is not a public internet address.");
            }

            var socket = new Socket(SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
            try
            {
                await socket.ConnectAsync(allowed, context.DnsEndPoint.Port, cancellationToken);
                return new NetworkStream(socket, ownsSocket: true);
            }
            catch
            {
                socket.Dispose();
                throw;
            }
        },
    };
}
