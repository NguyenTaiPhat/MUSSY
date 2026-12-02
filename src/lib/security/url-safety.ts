import net from "node:net";
import { sanitizeMediaUrl } from "@/types/player";

function isPrivateOrLoopbackIpv4(ip: string): boolean {
  const octets = ip.split(".").map(Number);
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a = 0, b = 0] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrLoopbackIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase().split("%")[0] ?? "";
  if (!normalized || normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("fe80:") || normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return true;
  }
  if (normalized.startsWith("::ffff:")) {
    const tail = normalized.slice("::ffff:".length);
    if (net.isIP(tail) === 4) {
      return isPrivateOrLoopbackIpv4(tail);
    }
    const hexParts = tail.split(":");
    if (hexParts.length === 2) {
      const hi = Number.parseInt(hexParts[0] ?? "", 16);
      const lo = Number.parseInt(hexParts[1] ?? "", 16);
      if (Number.isInteger(hi) && Number.isInteger(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrLoopbackIpv4(ipv4);
      }
    }
    return true;
  }
  return false;
}

export function isSafePublicHttpsUrl(rawUrl: string): URL | null {
  const safe = sanitizeMediaUrl(rawUrl);
  if (!safe || !safe.startsWith("https://")) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(safe);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" || !parsed.hostname) {
    return null;
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return null;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4 && isPrivateOrLoopbackIpv4(host)) {
    return null;
  }
  if (ipVersion === 6 && isPrivateOrLoopbackIpv6(host)) {
    return null;
  }

  return parsed;
}
