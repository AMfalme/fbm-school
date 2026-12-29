const GEOIP_URL = process.env.GEOIP_API_URL ?? "https://ip-api.com/json/?fields=status,countryCode";
const GEOIP_TIMEOUT_MS = 3000;

const PRIVATE_IP_PREFIXES = ["10.", "172.16.", "172.17.", "172.18.", "172.19.", "172.20.", "172.21.", "172.22.", "172.23.", "172.24.", "172.25.", "172.26.", "172.27.", "172.28.", "172.29.", "172.30.", "172.31.", "192.168.", "127.", "::1", "fe80."];

export const getClientIp = (request: Request): string | null => {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const candidates = forwarded ? forwarded.split(",").map((part) => part.trim()) : [];
  if (realIp) candidates.push(realIp.trim());

  for (const ip of candidates) {
    if (!ip || ip === "unknown") continue;
    if (PRIVATE_IP_PREFIXES.some((prefix) => ip.startsWith(prefix))) continue;
    return ip;
  }
  return null;
};

const countryCache = new Map<string, { code: string | null; expires: number }>();

const getCachedCountry = (ip: string): string | null => {
  const entry = countryCache.get(ip);
  if (!entry || Date.now() > entry.expires) return null;
  return entry.code;
};

const setCachedCountry = (ip: string, code: string | null): void => {
  countryCache.set(ip, { code, expires: Date.now() + 5 * 60 * 1000 });
};

export const lookupCountryByIp = async (
  ip: string,
  signal?: AbortSignal,
): Promise<string | null> => {
  try {
    const response = await fetch(`${GEOIP_URL}&ip=${encodeURIComponent(ip)}`, {
      signal,
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { status?: string; countryCode?: string; country?: string };
    if (data.status === "success" && data.countryCode) return data.countryCode.toUpperCase();
    return null;
  } catch {
    return null;
  }
};

export const detectCountry = async (
  request: Request,
): Promise<string | null> => {
  const ip = getClientIp(request);
  if (!ip) return null;
  const cached = getCachedCountry(ip);
  if (cached !== null) return cached;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GEOIP_TIMEOUT_MS);
  const code = await lookupCountryByIp(ip, controller.signal);
  clearTimeout(timeout);
  setCachedCountry(ip, code);
  return code;
};
