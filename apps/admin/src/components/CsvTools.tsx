import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Upload } from 'lucide-react';
import type { CsvImportResult } from '../lib/api';
import { MoreMenu, type MoreMenuItem } from './MoreMenu';

type Props = {
  onExport: () => Promise<void>;
  onImport: (file: File) => Promise<CsvImportResult>;
  onImported?: () => void | Promise<void>;
  onError?: (message: string) => void;
  onNotice?: (message: string) => void;
};

/** Export + import; collapses to ⋮ on narrow screens. */
export function CsvTools({
  onExport,
  onImport,
  onImported,
  onError,
  onNotice,
}: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  async function handleExport() {
    setBusy(true);
    try {
      await onExport();
    } catch (e) {
      onError?.(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(file: File) {
    setBusy(true);
    try {
      const result = await onImport(file);
      const msg = t('csv.importResult', {
        created: result.created,
        updated: result.updated,
        skipped: result.skipped,
        errors: result.errors.length,
      });
      onNotice?.(msg);
      if (result.errors.length) {
        onError?.(
          result.errors
            .slice(0, 5)
            .map((e) => t('csv.rowError', { row: e.row, message: e.message }))
            .join(' · '),
        );
      }
      await onImported?.();
    } catch (e) {
      onError?.(e instanceof Error ? e.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  }

  const items: MoreMenuItem[] = [
    {
      key: 'export',
      label: t('csv.export'),
      icon: Download,
      disabled: busy,
      onClick: () => void handleExport(),
    },
    {
      key: 'import',
      label: t('csv.import'),
      icon: Upload,
      disabled: busy,
      accept: '.csv,text/csv',
      onFile: (file) => handleFile(file),
    },
  ];

  return (
    <>
      <MoreMenu items={items} variant="inline" className="es-only-desktop" />
      <MoreMenu items={items} className="es-only-phone" />
    </>
  );
}
