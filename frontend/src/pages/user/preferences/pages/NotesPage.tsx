import type { GridFieldOption } from '@daracl/grid-react';
import type { Note, NoteViewMode } from '../apis';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { t } from '@/common/i18n';
import { deleteNotes, fetchNotes, markNoteViewed } from '../apis';
import { NoteDetail } from '../components/NoteDetail';
import { PageTitle } from '../index';

export { isUserNote, parseSystemNote } from '../components/NoteDetail';

const VIEW_MODES = [{ label: t('받은 쪽지'), value: 'recv' }, { label: t('보낸 쪽지'), value: 'send' }];

/** 받은 쪽지 : 읽은 날짜가 비어 있으면 아직 읽지 않은 쪽지다 */
const RECV_FIELDS: GridFieldOption[] = [
  { name: 'noteTitle', label: t('제목'), width: 200 },
  { name: 'regUserInfo', label: t('보낸 사람'), width: 120 },
  { name: 'regDt', label: t('받은 날짜'), width: 140 },
  { name: 'viewDt', label: t('읽은 날짜'), width: 140 },
];

const SEND_FIELDS: GridFieldOption[] = [
  { name: 'noteTitle', label: t('제목'), width: 240 },
  { name: 'recvText', label: t('받는 사람'), width: 200 },
  { name: 'regDt', label: t('보낸 날짜'), width: 150 },
];

/** 쪽지함(기존 preferences/noteMgmt.jsp) */
export default function NotesPage() {
  const [viewMode, setViewMode] = useState<NoteViewMode>('recv');
  const gridRef = useRef<ListGridHandle>(null);
  const load = useCallback(async (query: PageQuery) => {
    const result = await fetchNotes(viewMode, query);
    return { ...result, list: result.list.map((item) => ({ ...item, recvText: (item.recvUsers ?? []).join(', ') })) };
  }, [viewMode]);
  const [current, setCurrent] = useState<Note | null>(null);

  const changeMode = (mode: NoteViewMode) => {
    setViewMode(mode);
    setCurrent(null);
    gridRef.current?.clearChecked();
  };

  const open = (note: Note) => {
    setCurrent(note);
    if (viewMode === 'recv' && !note.viewDt) {
      markNoteViewed(note.noteId).then(() => gridRef.current?.reload()).catch(() => undefined);
    }
  };

  const onDelete = async () => {
    const ids = (gridRef.current?.checkedItems<Note>() ?? []).map((item) => item.noteId);
    if (ids.length === 0) {
      toast.error(t('삭제할 쪽지를 선택하세요.'));
      return;
    }
    if (!await confirmDialog({ title: t('쪽지 삭제'), message: t('선택한 쪽지 {0}건을 삭제할까요?', ids.length), confirmLabel: t('삭제'), destructive: true })) return;
    try {
      await deleteNotes(viewMode, ids);
      if (current && ids.includes(current.noteId)) setCurrent(null);
      gridRef.current?.clearChecked();
      gridRef.current?.reload();
      toast.success(t('삭제했습니다.'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const recv = viewMode === 'recv';

  return (
    <section>
      <PageTitle>{t('쪽지')}</PageTitle>
      <div className="grid gap-5 xl:grid-cols-2">
        <ListGrid<Note>
          ref={gridRef}
          label={recv ? t('받은 쪽지 목록') : t('보낸 쪽지 목록')}
          fields={recv ? RECV_FIELDS : SEND_FIELDS}
          load={load}
          deps={[viewMode]}
          dropdowns={[{ name: 'viewMode', label: t('쪽지함'), width: 130, options: VIEW_MODES, value: viewMode, onChange: (value) => changeMode(value === 'send' ? 'send' : 'recv') }]}
          searchPlaceholder={t('제목 검색')}
          buttons={[{ name: 'delete', label: t('삭제'), icon: 'delete', onClick: () => void onDelete() }]}
          checkbox
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight({ scrollX: true })}
          rowIdField="noteId"
          onRowClick={open}
          rowClickFields={['noteTitle']}
        />
        <section aria-label={t('쪽지 내용')} className="min-w-0 rounded-md border p-4">
          {current ? <NoteDetail key={`${viewMode}-${current.noteId}`} note={current} viewMode={viewMode} /> : <p className="text-sm text-muted-foreground">{t('쪽지를 선택하세요.')}</p>}
        </section>
      </div>
    </section>
  );
}
