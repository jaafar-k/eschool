import { useEffect, useState } from 'react';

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
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => mo.disconnect();
  }, [name, fallback]);

  return value;
}

export function useChartColors() {
  const brand = useCssVar('--brand-primary', '#1A6B7A');
  const leaf = useCssVar('--leaf', '#3D8B6E');
  const coral = useCssVar('--brand-secondary', '#E07A5F');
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
