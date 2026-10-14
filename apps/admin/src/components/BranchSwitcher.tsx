import { useTranslation } from 'react-i18next';
import type { School } from '../lib/api';
import { Select } from './Select';

type Props = {
  branches: School[];
  value: string;
  disabled?: boolean;
  onChange: (schoolId: string) => void;
};

function branchLabel(b: School) {
  return b.area ? `${b.area} - ${b.name}` : b.name;
}

export function BranchSwitcher({
  branches,
  value,
  disabled,
  onChange,
}: Props) {
  const { t } = useTranslation();

  return (
    <div className="es-branch">
      <span className="es-nav-group-label px-0">{t('nav.activeBranch')}</span>
      <Select
        size="sm"
        className="mt-1"
        options={branches.map((b) => ({
          value: b.id,
          label: branchLabel(b),
        }))}
        value={value}
        onChange={onChange}
        disabled={disabled}
        aria-label={t('nav.activeBranch')}
        placeholder={t('nav.branch')}
      />
    </div>
  );
}
