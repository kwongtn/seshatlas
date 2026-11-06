// What a session records about where it started: a coarse network and a user-agent summary. A full
// address is never stored (docs/IMPLEMENTATION.md §6, security review).
import { isIP } from 'node:net';

/** `203.0.113.0/24` or `2001:db8:1::/48`; null for an address that is missing or not an IP. */
export function coarsenIp(raw: string | undefined): string | null {
  if (!raw) return null;
  const ip = raw.replace(/%.*$/, '');
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip)?.[1];
  const v4 = mapped ?? ip;
  if (isIP(v4) === 4) return `${v4.split('.').slice(0, 3).join('.')}.0/24`;
  if (isIP(ip) !== 6) return null;
  const [head = '', tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = ip.includes('::')
    ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t]
    : h;
  // IPv4 written as hex groups (`::ffff:cb00:714d`, K3) is that IPv4 network, not the loopback /48 below.
  if (
    groups.length === 8 &&
    groups.slice(0, 5).every((g) => /^0+$/.test(g)) &&
    /^0*ffff$/i.test(groups[5] ?? '')
  ) {
    const [hi, lo] = [Number.parseInt(groups[6] ?? '', 16), Number.parseInt(groups[7] ?? '', 16)];
    if (hi >= 0 && lo >= 0) return `${hi >> 8}.${hi & 255}.${lo >> 8}.0/24`;
  }
  const first = groups.slice(0, 3).map((g) => g.replace(/^0+(?=.)/, '').toLowerCase());
  return `${first.join(':')}::/48`;
}

/** "Chrome" on "macOS": enough to recognise a device; null when nothing is recognised. */
export function summarizeUserAgent(ua: string | null): {
  browser: string | null;
  os: string | null;
} {
  if (!ua) return { browser: null, os: null };
  const browser = /\bEdg(?:e|A|iOS)?\//.test(ua)
    ? 'Edge'
    : /\bOPR\/|\bOpera\b/.test(ua)
      ? 'Opera'
      : /\b(?:Firefox|FxiOS)\//.test(ua)
        ? 'Firefox'
        : /\b(?:Chrome|CriOS|HeadlessChrome)\//.test(ua)
          ? 'Chrome'
          : /\bSafari\//.test(ua) && /\bVersion\//.test(ua)
            ? 'Safari'
            : /\bcurl\//.test(ua)
              ? 'curl'
              : null;
  const os = /\b(?:iPhone|iPad|iPod)\b/.test(ua)
    ? 'iOS'
    : /\bAndroid\b/.test(ua)
      ? 'Android'
      : /\bCrOS\b/.test(ua)
        ? 'ChromeOS'
        : /\bMac OS X\b|\bMacintosh\b/.test(ua)
          ? 'macOS'
          : /\bWindows\b/.test(ua)
            ? 'Windows'
            : /\bLinux\b|\bX11\b/.test(ua)
              ? 'Linux'
              : null;
  return { browser, os };
}
