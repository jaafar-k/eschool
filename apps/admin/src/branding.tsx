import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api, type School } from './lib/api';

const DEFAULT_PRIMARY = '#1A6B7A';
const DEFAULT_SECONDARY = '#E07A5F';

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

  const primary = school?.primaryColor || DEFAULT_PRIMARY;
  const secondary = school?.secondaryColor || DEFAULT_SECONDARY;

  useEffect(() => {
    document.documentElement.style.setProperty('--brand-primary', primary);
    document.documentElement.style.setProperty('--brand-secondary', secondary);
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
