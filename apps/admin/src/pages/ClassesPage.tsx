import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  School,
  UserPlus,
  Link2,
  Layers,
  Users,
  CalendarClock,
  Download,
  Upload,
  Plus,
} from 'lucide-react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { ListToolbar, SortableTh } from '../components/ListToolbar';
import type { MoreMenuItem } from '../components/MoreMenu';
import {
  BulkDeleteBar,
  DeleteRowButton,
  EditRowLink,
  RowCheckbox,
  SelectAllTh,
} from '../components/BulkActions';
import { EmptyState } from '../components/EmptyState';
import { PhoneList, PhoneRow, PhoneSelectAll } from '../components/PhoneList';
import { useListQuery } from '../hooks/useListQuery';
import { useRowSelection } from '../hooks/useRowSelection';
import { toast } from '../lib/toast';

type ClassRow = {
  id: string;
  name: string;
  gradeLevel?: string;
  sectionCode?: string;
  groupId?: string;
  group?: { id: string; name: string; gradeLevel?: string };
  teacher?: { firstName: string; lastName: string };
  _count?: { enrollments: number };
};

export function ClassesPage() {
  const { t } = useTranslation();
  const [classes, setClasses] = useState<ClassRow[]>([]);

  async function load() {
    setClasses(await api.classes.list());
  }

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, []);

  const searchKeys = useCallback(
    (c: ClassRow) => [
      c.name,
      c.gradeLevel,
      c.sectionCode,
      c.group?.name,
      c.teacher ? `${c.teacher.firstName} ${c.teacher.lastName}` : '',
    ],
    [],
  );
  const getSortValue = useCallback((c: ClassRow, key: string) => {
    switch (key) {
      case 'group':
        return c.group?.name ?? '';
      case 'section':
        return c.name;
      case 'grade':
        return c.gradeLevel ?? '';
      case 'teacher':
        return c.teacher
          ? `${c.teacher.firstName} ${c.teacher.lastName}`
          : '';
      case 'students':
        return c._count?.enrollments ?? 0;
      default:
        return '';
    }
  }, []);

  const list = useListQuery({
    items: classes,
    searchKeys,
    getSortValue,
    defaultSortKey: 'group',
  });

  const pageIds = useMemo(
    () => list.pageItems.map((c) => c.id),
    [list.pageItems],
  );
  const sel = useRowSelection(pageIds);

  async function onDeactivate(id: string) {
    if (!window.confirm(t('common.confirmDeactivate'))) return;
    try {
      await api.classes.remove(id);
      sel.clear();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  async function onBulkDeactivate() {
    if (
      !window.confirm(
        t('common.confirmBulkDeactivate', { count: sel.selectedIds.length }),
      )
    ) {
      return;
    }
    try {
      await api.classes.bulkRemove(sel.selectedIds);
      sel.clear();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed');
    }
  }

  const moreItems: MoreMenuItem[] = useMemo(
    () => [
      {
        key: 'group',
        label: t('classes.createGroup'),
        icon: Layers,
        to: '/classes/new-group',
      },
      {
        key: 'enroll',
        label: t('classes.enroll'),
        icon: UserPlus,
        to: '/classes/enroll',
      },
      {
        key: 'link',
        label: t('classes.linkParent'),
        icon: Link2,
        to: '/classes/link-parent',
      },
      {
        key: 'export',
        label: t('csv.export'),
        icon: Download,
        onClick: () => {
          void api.classes.exportEnrollmentsCsv().catch((e) => {
            toast.error(e instanceof Error ? e.message : t('common.error'));
          });
        },
      },
      {
        key: 'import',
        label: t('csv.import'),
        icon: Upload,
        accept: '.csv,text/csv',
        onFile: async (file) => {
          try {
            const result = await api.classes.importEnrollmentsCsv(file);
            toast.success(
              t('csv.importResult', {
                created: result.created,
                updated: result.updated,
                skipped: result.skipped,
                errors: result.errors.length,
              }),
            );

            if (result.errors.length) {
              toast.error(
                result.errors
                  .slice(0, 5)
                  .map((e) =>
                    t('csv.rowError', { row: e.row, message: e.message }),
                  )
                  .join(' · '),
              );
            }
            await load();
          } catch (e) {
            toast.error(e instanceof Error ? e.message : t('common.error'));
          }
        },
      },
    ],
    [t],
  );

  const filtered = Boolean(list.query.trim());
  const emptyState =
    list.total === 0 ? (
      <EmptyState
        compact
        icon={School}
        title={filtered ? t('common.emptyFiltered') : t('classes.empty')}
        hint={
          filtered ? t('common.emptyFilteredHint') : t('classes.emptyHint')
        }
        action={
          filtered ? undefined : (
            <Link
              to="/classes/new-section"
              className="es-btn inline-flex items-center gap-1.5 text-sm py-2 px-3"
            >
              <Plus size={14} strokeWidth={2.25} />
              {t('classes.createSection')}
            </Link>
          )
        }
      />
    ) : undefined;

  return (
    <div>
      <PageHeader
        title={t('classes.title')}
        icon={School}
        createTo="/classes/new-section"
        createLabel={t('classes.createSection')}
        moreItems={moreItems}
      />

      <ListToolbar
        query={list.query}
        onQueryChange={list.setQuery}
        searchPlaceholder={t('common.search')}
        page={list.page}
        pageCount={list.pageCount}
        total={list.total}
        onPageChange={list.setPage}
        pageSize={list.pageSize}
      />
      <BulkDeleteBar
        selectedCount={sel.selectedIds.length}
        onBulkDelete={onBulkDeactivate}
        labelKey="common.deactivateSelected"
      />

      {list.pageItems.length > 0 ? (
        <PhoneSelectAll
          checked={sel.allPageSelected}
          indeterminate={sel.somePageSelected}
          onChange={sel.toggleAllOnPage}
          label={t('common.selectAllPage')}
        />
      ) : null}

      <PhoneList empty={emptyState}>
        {list.pageItems.map((c) => (
          <PhoneRow
            key={c.id}
            title={c.name}
            meta={
              <>
                {c.group?.name ? <span>{c.group.name}</span> : null}
                {c.gradeLevel ? (
                  <>
                    {c.group?.name ? <span aria-hidden>·</span> : null}
                    <span>{c.gradeLevel}</span>
                  </>
                ) : null}
                <span aria-hidden>·</span>
                <span>
                  {c.teacher
                    ? `${c.teacher.firstName} ${c.teacher.lastName}`
                    : '-'}
                </span>
                <span aria-hidden>·</span>
                <span>
                  {t('classes.students')}: {c._count?.enrollments ?? 0}
                </span>
              </>
            }
            selected={sel.isSelected(c.id)}
            onSelectChange={() => sel.toggle(c.id)}
            selectLabel={c.name}
            actions={
              <>
                <Link
                  to={`/classes/${c.id}/roster`}
                  className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                  aria-label={t('classes.roster')}
                  title={t('classes.roster')}
                >
                  <Users size={13} />
                  <span className="es-action-label">{t('classes.roster')}</span>
                </Link>
                <Link
                  to={`/schedule?classId=${c.id}`}
                  className="es-row-action inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                  aria-label={t('nav.schedule')}
                  title={t('nav.schedule')}
                >
                  <CalendarClock size={13} />
                  <span className="es-action-label">{t('nav.schedule')}</span>
                </Link>
                <EditRowLink to={`/classes/${c.id}/edit`} />
                <DeleteRowButton
                  onClick={() => onDeactivate(c.id)}
                  labelKey="common.deactivate"
                />
              </>
            }
          />
        ))}
      </PhoneList>

      <div className="es-table-wrap es-list-desktop overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="es-thead">
            <tr>
              <SelectAllTh
                checked={sel.allPageSelected}
                indeterminate={sel.somePageSelected}
                onChange={sel.toggleAllOnPage}
              />
              <SortableTh
                label={t('classes.mainClass')}
                sortKey="group"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('classes.section')}
                sortKey="section"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('classes.gradeCol')}
                sortKey="grade"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('classes.teacher')}
                sortKey="teacher"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <SortableTh
                label={t('classes.students')}
                sortKey="students"
                activeKey={list.sortKey}
                dir={list.sortDir}
                onSort={list.toggleSort}
              />
              <th className="px-4 py-3">{t('common.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems.map((c) => (
              <tr key={c.id} className="es-tr">
                <RowCheckbox
                  checked={sel.isSelected(c.id)}
                  onChange={() => sel.toggle(c.id)}
                />
                <td className="px-4 py-3">{c.group?.name ?? '-'}</td>
                <td className="px-4 py-3 font-medium">
                  <div className="flex flex-col gap-0.5">
                    <span>{c.name}</span>
                    {c.groupId ? (
                      <Link
                        to={`/classes/groups/${c.groupId}/edit`}
                        className="text-xs font-normal text-[color:var(--brand-fg)]"
                      >
                        {t('classes.editGroup')}
                      </Link>
                    ) : null}
                  </div>
                </td>
                <td className="px-4 py-3">{c.gradeLevel ?? '-'}</td>
                <td className="px-4 py-3">
                  {c.teacher
                    ? `${c.teacher.firstName} ${c.teacher.lastName}`
                    : '-'}
                </td>
                <td className="px-4 py-3">
                  <Link
                    to={`/classes/${c.id}/roster`}
                    className="inline-flex items-center gap-1 text-[color:var(--brand-fg)] font-medium"
                  >
                    <Users size={14} />
                    {c._count?.enrollments ?? 0}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/classes/${c.id}/roster`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                    >
                      <Users size={13} />
                      {t('classes.roster')}
                    </Link>
                    <Link
                      to={`/schedule?classId=${c.id}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand-fg)]"
                    >
                      <CalendarClock size={13} />
                      {t('nav.schedule')}
                    </Link>
                    <EditRowLink to={`/classes/${c.id}/edit`} />
                    <DeleteRowButton
                      onClick={() => onDeactivate(c.id)}
                      labelKey="common.deactivate"
                    />
                  </div>
                </td>
              </tr>
            ))}
            {list.total === 0 && (
              <tr>
                <td colSpan={7} className="p-0">
                  {emptyState}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
