import { afterEach, describe, expect, it } from 'vitest';
import {
  isDeployedRuntime,
  parseCorsOrigins,
  requireCorsOriginsForDeploy,
} from './cors-origin.js';

describe('cors-origin', () => {
  const prevCors = process.env.CORS_ORIGIN;
  const prevNode = process.env.NODE_ENV;
  const prevVercel = process.env.VERCEL;

  afterEach(() => {
    if (prevCors === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = prevCors;
    process.env.NODE_ENV = prevNode;
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  });

  it('parses comma-separated origins and https-prefixes bare hosts', () => {
    expect(parseCorsOrigins('admin.example.com, https://other.example.com')).toEqual([
      'https://admin.example.com',
      'https://other.example.com',
    ]);
  });

  it('treats empty / whitespace as no allowlist', () => {
    expect(parseCorsOrigins('')).toEqual([]);
    expect(parseCorsOrigins('  ,  ')).toEqual([]);
  });

  it('allows empty CORS_ORIGIN outside deployed runtimes', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.VERCEL;
    delete process.env.CORS_ORIGIN;
    expect(requireCorsOriginsForDeploy()).toEqual([]);
  });

  it('refuses empty CORS_ORIGIN when NODE_ENV=production', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.VERCEL;
    delete process.env.CORS_ORIGIN;
    expect(() => requireCorsOriginsForDeploy()).toThrow(/CORS_ORIGIN/);
  });

  it('refuses empty CORS_ORIGIN when VERCEL is set', () => {
    process.env.NODE_ENV = 'test';
    process.env.VERCEL = '1';
    delete process.env.CORS_ORIGIN;
    expect(() => requireCorsOriginsForDeploy()).toThrow(/CORS_ORIGIN/);
  });

  it('accepts allowlist in production', () => {
    process.env.NODE_ENV = 'production';
    expect(requireCorsOriginsForDeploy('https://admin.example.com')).toEqual([
      'https://admin.example.com',
    ]);
  });

  it('detects deployed runtime via production or VERCEL', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.VERCEL;
    expect(isDeployedRuntime()).toBe(true);
    process.env.NODE_ENV = 'development';
    process.env.VERCEL = '1';
    expect(isDeployedRuntime()).toBe(true);
    delete process.env.VERCEL;
    expect(isDeployedRuntime()).toBe(false);
  });
});
