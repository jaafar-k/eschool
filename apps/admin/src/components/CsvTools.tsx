import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Upload } from 'lucide-react';
import type { CsvImportResult } from '../lib/api';

type Props = {
  onExport: () => Promise<void>;
  onImport: (file: File) => Promise<CsvImportResult>;
  onImported?: () => void | Promise<void>;
  onError?: (message: string) => void;
  onNotice?: (message: string) => void;
};

/** Compact export + import controls for admin list headers. */
export function CsvTools({
  onExport,
  onImport,
  onImported,
  onError,
  onNotice,
}: Props) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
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

  async function handleFile(file: File | undefined) {
    if (!file) return;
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
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
        disabled={busy}
        onClick={() => void handleExport()}
      >
        <Download size={15} />
        {t('csv.export')}
      </button>
      <button
        type="button"
        className="es-btn es-btn--ghost inline-flex items-center gap-1.5"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        <Upload size={15} />
        {t('csv.import')}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
    </div>
  );
}
