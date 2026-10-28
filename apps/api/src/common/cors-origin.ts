/** Parse CORS_ORIGIN (comma-separated). Bare hosts get https://. */
export function parseCorsOrigins(raw = process.env.CORS_ORIGIN): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((o) => (/^https?:\/\//i.test(o) ? o : `https://${o}`));
}

/** True on Vercel / NODE_ENV=production — open CORS must not be the default. */
export function isDeployedRuntime(): boolean {
  return (
    process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL)
  );
}

/**
 * Deployed runtimes require an explicit allowlist (CORS + cookie CSRF).
 * Local/dev may leave CORS_ORIGIN empty for reflective CORS.
 */
export function requireCorsOriginsForDeploy(
  raw = process.env.CORS_ORIGIN,
): string[] {
  const origins = parseCorsOrigins(raw);
  if (isDeployedRuntime() && origins.length === 0) {
    throw new Error(
      'CORS_ORIGIN must be set in production/deploy (comma-separated admin origins). Refusing open CORS and skipped cookie CSRF.',
    );
  }
  return origins;
}
