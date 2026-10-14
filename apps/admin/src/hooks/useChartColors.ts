import { useEffect, useState } from 'react';
import {
  DEFAULT_PRIMARY,
  DEFAULT_SECONDARY,
} from '../lib/brandDefaults';

/** Resolve a CSS custom property to a concrete color for canvas/SVG charts. */
export function useCssVar(name: string, fallback: string): string {
  const [value, setValue] = useState(fallback);

  useEffect(() => {
    const read = () => {
      const raw = getComputedStyle(document.documentElement)
        .getPropertyValue(name)
        .trim();
      setValue(raw || fallback);
    };
    read();
    // BrandingProvider writes inline styles; also watch class for dark mode.
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    });
    return () => mo.disconnect();
  }, [name, fallback]);

  return value;
}

export function useChartColors() {
  // Fallbacks only - live values come from --brand-* set by BrandingProvider.
  const brand = useCssVar('--brand-primary', DEFAULT_PRIMARY);
  const leaf = useCssVar('--leaf', '#3D8B6E');
  const coral = useCssVar('--brand-secondary', DEFAULT_SECONDARY);
  const dusk = useCssVar('--dusk', '#5B6EA8');
  const sun = useCssVar('--sun', '#C47A2C');
  const muted = useCssVar('--muted', '#5C6B73');
  const line = useCssVar('--line', '#E2E5E8');
  const ink = useCssVar('--page-fg', '#1C2A32');

  return {
    brand,
    leaf,
    coral,
    dusk,
    sun,
    muted,
    line,
    ink,
    palette: [brand, leaf, coral, dusk, sun],
  };
}
