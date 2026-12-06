export function isCorsOriginAllowed(
  origin: string | undefined,
  production: boolean,
  allowedOrigins: ReadonlySet<string>
): boolean {
  return !production || !origin || allowedOrigins.has(origin);
}
