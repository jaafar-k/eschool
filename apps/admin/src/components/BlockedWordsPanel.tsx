import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';

export type BlockedCatalog = { en: string[]; fr: string[]; ar: string[] };
type Lang = keyof BlockedCatalog;

type Props = {
  catalog: BlockedCatalog;
  hint: string;
  langLabel: (lang: Lang) => string;
  busy?: boolean;
  onAdd: (lang: Lang, word: string) => Promise<void>;
  onRemove: (lang: Lang, word: string) => Promise<void>;
};

export function BlockedWordsPanel({
  catalog,
  hint,
  langLabel,
  busy,
  onAdd,
  onRemove,
}: Props) {
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState<Record<Lang, string>>({
    en: '',
    fr: '',
    ar: '',
  });
  const [adding, setAdding] = useState<Lang | null>(null);

  async function submitAdd(lang: Lang) {
    const word = drafts[lang].trim();
    if (!word || busy) return;
    setAdding(lang);
    try {
      await onAdd(lang, word);
      setDrafts((d) => ({ ...d, [lang]: '' }));
    } finally {
      setAdding(null);
    }
  }

  return (
    <div className="es-card p-4 mb-4 space-y-3 text-sm">
      <p className="es-muted text-xs">{hint}</p>
      {(['en', 'fr', 'ar'] as const).map((lang) => (
        <div key={lang}>
          <div className="font-semibold text-xs uppercase tracking-wide mb-1">
            {langLabel(lang)}
          </div>
          <div className="flex flex-wrap gap-1.5 items-center">
            {catalog[lang].map((w) => (
              <span
                key={`${lang}-${w}`}
                className="inline-flex items-center gap-1 ps-2 pe-1 py-0.5 rounded bg-[var(--soft-bg)] text-xs"
              >
                {w}
                <button
                  type="button"
                  className="inline-flex items-center justify-center h-4 w-4 rounded es-muted hover:text-[var(--page-fg)] hover:bg-[var(--line)]"
                  aria-label={t('common.delete')}
                  disabled={busy}
                  onClick={() => void onRemove(lang, w)}
                >
                  <X size={11} strokeWidth={2.5} />
                </button>
              </span>
            ))}
            <form
              className="inline-flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                void submitAdd(lang);
              }}
            >
              <input
                className="es-input text-xs py-0.5 px-2 w-28 min-w-0"
                value={drafts[lang]}
                disabled={busy || adding === lang}
                placeholder={t('common.add')}
                onChange={(e) =>
                  setDrafts((d) => ({ ...d, [lang]: e.target.value }))
                }
                aria-label={`${langLabel(lang)} - ${t('common.add')}`}
              />
              <button
                type="submit"
                className="es-icon-btn"
                disabled={busy || adding === lang || !drafts[lang].trim()}
                aria-label={t('common.add')}
              >
                <Plus size={14} strokeWidth={2.5} />
              </button>
            </form>
          </div>
        </div>
      ))}
    </div>
  );
}
