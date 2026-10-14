import { useTranslation } from 'react-i18next';

export const APP_ROLES = [
  'ADMIN',
  'ORG_ADMIN',
  'TEACHER',
  'PARENT',
  'STUDENT',
] as const;

export type AppRole = (typeof APP_ROLES)[number];

const ROLE_CLASS: Record<string, string> = {
  STUDENT: 'es-role es-role--student',
  TEACHER: 'es-role es-role--teacher',
  PARENT: 'es-role es-role--parent',
  ADMIN: 'es-role es-role--admin',
  ORG_ADMIN: 'es-role es-role--org-admin',
};

/** Sentence-case UI label for a role enum (API/CSV keep the code). */
export function roleLabel(
  t: (key: string, opts?: { defaultValue?: string }) => string,
  role: string,
): string {
  return t(`common.roles.${role}`, { defaultValue: role });
}

/** Compact tinted chip - shows a human label, never the raw enum. */
export function RoleBadge({ role }: { role?: string | null }) {
  const { t } = useTranslation();
  if (!role) return <span className="es-muted">-</span>;
  return (
    <span className={ROLE_CLASS[role] ?? 'es-role'}>{roleLabel(t, role)}</span>
  );
}
