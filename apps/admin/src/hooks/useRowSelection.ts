import { useCallback, useMemo, useState } from 'react';

/** Checkbox selection for the current list page. */
export function useRowSelection(pageIds: string[]) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const pageIdKey = pageIds.join(',');

  const selectedOnPage = useMemo(() => {
    void pageIdKey;
    return pageIds.filter((id) => selected.has(id));
  }, [pageIds, pageIdKey, selected]);

  const allPageSelected =
    pageIds.length > 0 && selectedOnPage.length === pageIds.length;

  const somePageSelected =
    selectedOnPage.length > 0 && selectedOnPage.length < pageIds.length;

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAllOnPage = useCallback(() => {
    setSelected((prev) => {
      const next = new Set(prev);
      const allSelected = pageIds.every((id) => next.has(id));
      if (allSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  }, [pageIds]);

  const clear = useCallback(() => setSelected(new Set()), []);

  const selectedIds = useMemo(() => [...selected], [selected]);

  return {
    selected,
    selectedIds,
    selectedOnPage,
    allPageSelected,
    somePageSelected,
    toggle,
    toggleAllOnPage,
    clear,
    isSelected: (id: string) => selected.has(id),
  };
}
