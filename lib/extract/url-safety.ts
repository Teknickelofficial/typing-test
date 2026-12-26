import ipaddr from "ipaddr.js";

const MAX_URL_LENGTH = 2048;
const ALLOWED_PORTS = new Set(["", "80", "443"]);

/**
 * Turns what a person might paste ("example.com/story") into an http(s) URL.
 * Returns null for unsupported schemes, credentials, odd ports and garbage.
 */
export function normalizeInputUrl(rawInput: string): URL | null {
  const raw = rawInput.trim();
  if (!raw || raw.length > MAX_URL_LENGTH) return null;

  const candidate = raw.includes("://") ? raw : `https://${raw}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (!url.hostname) return null;
  if (!ALLOWED_PORTS.has(url.port)) return null;
  if (url.href.length > MAX_URL_LENGTH) return null;

  return url;
}

export function stripIpv6Brackets(hostname: string): string {
  return hostname.startsWith("[") && hostname.endsWith("]")
    ? hostname.slice(1, -1)
    : hostname;
}

/**
 * True only for globally routable unicast addresses. Loopback, private,
 * link-local, carrier-grade NAT, documentation, multicast and IPv4-mapped
 * private addresses all return false.
 */
export function isPublicIp(address: string): boolean {
  try {
    const parsed = ipaddr.parse(stripIpv6Brackets(address));
    const range = parsed.range();
    if (parsed.kind() === "ipv6") {
      const v6 = parsed as ipaddr.IPv6;
      if (v6.isIPv4MappedAddress()) {
        return isPublicIp(v6.toIPv4Address().toString());
      }
    }
    return range === "unicast";
  } catch {
    return false;
  }
}

export function isPublicIpv4(address: string): boolean {
  if (!ipaddr.isValid(address) || ipaddr.parse(address).kind() !== "ipv4") {
    return false;
  }
  return isPublicIp(address);
}
