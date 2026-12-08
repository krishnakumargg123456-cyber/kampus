function matchesAllowedOrigin(origin: string, rule: string): boolean {
  if (rule === '*' || rule === origin) return true;
  if (!rule.includes('*')) return false;

  try {
    const originUrl = new URL(origin);
    const hasProtocol = rule.includes('://');
    const [ruleProto, ruleHostPattern] = hasProtocol ? rule.split('://') : ['', rule];
    if (hasProtocol && `${originUrl.protocol.replace(/:$/, '')}` !== ruleProto.toLowerCase()) {
      return false;
    }
    if (ruleHostPattern.startsWith('*.')) {
      const suffix = ruleHostPattern.slice(1).toLowerCase(); // e.g. ".vercel.app"
      const host = originUrl.hostname.toLowerCase();
      return host.endsWith(suffix) && host.length > suffix.length;
    }
  } catch {
    return false;
  }
  return false;
}

export function isCorsOriginAllowed(
  origin: string | undefined,
  production: boolean,
  allowedOrigins: ReadonlySet<string>
): boolean {
  if (!production || !origin) return true;
  if (allowedOrigins.has(origin)) return true;

  for (const rule of allowedOrigins) {
    if (matchesAllowedOrigin(origin, rule)) {
      return true;
    }
  }
  return false;
}
