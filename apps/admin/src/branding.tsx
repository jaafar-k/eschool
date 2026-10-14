import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api, type School } from './lib/api';
import {
  DEFAULT_PRIMARY,
  DEFAULT_PRIMARY_DEEP,
  DEFAULT_SECONDARY,
} from './lib/brandDefaults';

export {
  DEFAULT_PRIMARY,
  DEFAULT_PRIMARY_DEEP,
  DEFAULT_SECONDARY,
} from './lib/brandDefaults';

const INK = '#152028';
const ON_DARK = '#ffffff';
/** WCAG-ish threshold: above → treat as light fill / need dark ink. */
const LIGHT_LUM = 0.55;

type BrandingCtx = {
  school: School | null;
  primary: string;
  secondary: string;
  refresh: () => Promise<void>;
};

const Ctx = createContext<BrandingCtx>({
  school: null,
  primary: DEFAULT_PRIMARY,
  secondary: DEFAULT_SECONDARY,
  refresh: async () => {},
});

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number) {
  return `#${[r, g, b]
    .map((c) =>
      Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0'),
    )
    .join('')}`;
}

/** Relative luminance 0–1 (sRGB, WCAG). */
export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isLightColor(hex: string): boolean {
  return relativeLuminance(hex) > LIGHT_LUM;
}

/** Darker companion for pressed states / text when brand is a pastel fill. */
export function deepFromBrand(hex: string, fallback = DEFAULT_PRIMARY_DEEP): string {
  const rgb = parseHex(hex);
  if (!rgb) return fallback;
  const [r, g, b] = rgb;
  if (!isLightColor(hex)) {
    return toHex(r * 0.75, g * 0.75, b * 0.75);
  }
  return toHex(r * 0.35 + 20, g * 0.42 + 28, b * 0.28 + 16);
}

/** Text/icon color on light surfaces - brand if dark enough, else deepened. */
export function brandFg(hex: string, fallback = DEFAULT_PRIMARY_DEEP): string {
  return isLightColor(hex) ? deepFromBrand(hex, fallback) : hex;
}

/** Label color on a brand-filled button. */
export function onBrandFill(hex: string): string {
  return isLightColor(hex) ? INK : ON_DARK;
}

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [school, setSchool] = useState<School | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSchool(await api.schools.mine());
    } catch {
      setSchool(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Prefer school branding; fall back only when unset so admins can restyle each campus.
  const primary = school?.primaryColor || DEFAULT_PRIMARY;
  const secondary = school?.secondaryColor || DEFAULT_SECONDARY;

  useEffect(() => {
    const root = document.documentElement.style;
    const primaryDeep = deepFromBrand(primary);
    const primaryFg = brandFg(primary);
    const secondaryFg = brandFg(secondary, primaryDeep);

    root.setProperty('--brand-primary', primary);
    root.setProperty('--brand-secondary', secondary);
    root.setProperty('--brand-primary-deep', primaryDeep);
    root.setProperty('--brand-fg', primaryFg);
    root.setProperty('--brand-secondary-fg', secondaryFg);
    root.setProperty('--btn-bg', primary);
    root.setProperty('--btn-fg', onBrandFill(primary));
  }, [primary, secondary]);

  return (
    <Ctx.Provider value={{ school, primary, secondary, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

export function useBranding() {
  return useContext(Ctx);
}
