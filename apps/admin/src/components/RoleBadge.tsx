const ROLE_CLASS: Record<string, string> = {
  STUDENT: 'es-role es-role--student',
  TEACHER: 'es-role es-role--teacher',
  PARENT: 'es-role es-role--parent',
  ADMIN: 'es-role es-role--admin',
  ORG_ADMIN: 'es-role es-role--org-admin',
};

/** Compact color chip for the five app roles in admin tables. */
export function RoleBadge({ role }: { role?: string | null }) {
  if (!role) return <span className="es-muted">—</span>;
  return (
    <span className={ROLE_CLASS[role] ?? 'es-role'}>{role}</span>
  );
}
