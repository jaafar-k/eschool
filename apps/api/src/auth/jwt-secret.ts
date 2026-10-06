import { ConfigService } from '@nestjs/config';

const MIN_LEN = 16;

function readSecret(config?: ConfigService): string | undefined {
  // PassportStrategy can swallow constructor DI; env is always set at boot.
  return (config?.get<string>('JWT_SECRET') ?? process.env.JWT_SECRET)?.trim();
}

/** Require a strong JWT secret — never fall back to a known default. */
export function requireJwtSecret(config?: ConfigService): string {
  const secret = readSecret(config);
  if (!secret || secret.length < MIN_LEN) {
    throw new Error(
      `JWT_SECRET must be set (min ${MIN_LEN} characters). Refusing to start with a weak/missing secret.`,
    );
  }
  return secret;
}
