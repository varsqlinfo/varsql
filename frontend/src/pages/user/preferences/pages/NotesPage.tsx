import type { Note, NoteViewMode } from '../apis';
import { Search, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { Paginator } from '@/common/components/Paginator';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@/common/components/ui/table';
import { usePagedList } from '@/common/hooks/usePagedList';
import { useSelection } from '@/common/hooks/useSelection';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { FormAlert } from '@/layouts/AuthLayout';
import { deleteNotes, fetchNotes, markNoteViewed } from '../apis';
import { NoteDetail } from '../components/NoteDetail';
import { PageTitle } from '../index';

export { isUserNote, parseSystemNote } from '../components/NoteDetail';

/** 쪽지함(기존 preferences/noteMgmt.jsp) */
export default function NotesPage() {
  const [viewMode, setViewMode] = useState<NoteViewMode>('recv');
  const list = usePagedList((query) => fetchNotes(viewMode, query), [viewMode]);
  const selection = useSelection(list.items.map((item) => item.noteId));
  const [current, setCurrent] = useState<Note | null>(null);

  const changeMode = (mode: NoteViewMode) => {
    setViewMode(mode);
    setCurrent(null);
    selection.clear();
  };

  const open = (note: Note) => {
    setCurrent(note);
    if (viewMode === 'recv' && !note.viewDt) {
      markNoteViewed(note.noteId).then(list.reload).catch(() => undefined);
    }
  };

  const onDelete = async () => {
    if (selection.selected.length === 0) {
      toast.error(t('삭제할 쪽지를 선택하세요.'));
      return;
    }
    if (!await confirmDialog({ title: t('쪽지 삭제'), message: t('선택한 쪽지 {0}건을 삭제할까요?', selection.selected.length), confirmLabel: t('삭제'), destructive: true })) return;
    try {
      await deleteNotes(viewMode, selection.selected);
      if (current && selection.isSelected(current.noteId)) setCurrent(null);
      selection.clear();
      list.reload();
      toast.success(t('삭제했습니다.'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const recv = viewMode === 'recv';
  const columns = recv ? 5 : 4;

  return (
    <section>
      <PageTitle>{t('쪽지')}</PageTitle>
      <div className="grid gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div role="radiogroup" aria-label={t('쪽지함')} className="flex rounded-md border p-0.5">
              {([['recv', t('받은 쪽지')], ['send', t('보낸 쪽지')]] as const).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={viewMode === mode}
                  className={cn('rounded px-3 py-1 text-sm', viewMode === mode ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}
                  onClick={() => changeMode(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
            <form
              role="search"
              className="flex min-w-48 flex-1 gap-1"
              onSubmit={(event) => {
                event.preventDefault();
                list.search();
              }}
            >
              <Input aria-label={t('쪽지 제목 검색')} placeholder={t('제목 검색')} value={list.keyword} onChange={(e) => list.setKeyword(e.target.value)} />
              <Button type="submit" variant="outline" size="icon" aria-label={t('검색')}><Search /></Button>
            </form>
            <Button variant="outline" size="sm" onClick={onDelete}>
              <Trash2 />
              {t('삭제')}
            </Button>
          </div>
          {list.error && <FormAlert type="error">{list.error}</FormAlert>}
          <Table aria-label={recv ? t('받은 쪽지 목록') : t('보낸 쪽지 목록')} aria-busy={list.loading} className="rounded-md border">
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <input type="checkbox" aria-label={t('전체 선택')} checked={selection.allSelected} onChange={selection.toggleAll} />
                </TableHead>
                <TableHead>{t('제목')}</TableHead>
                {recv ? <TableHead>{t('보낸 사람')}</TableHead> : <TableHead>{t('받는 사람')}</TableHead>}
                <TableHead>{recv ? t('받은 날짜') : t('보낸 날짜')}</TableHead>
                {recv && <TableHead>{t('읽은 날짜')}</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((item) => (
                <TableRow key={item.noteId} aria-selected={current?.noteId === item.noteId}>
                  <TableCell>
                    <input type="checkbox" aria-label={t('{0} 선택', item.noteTitle)} checked={selection.isSelected(item.noteId)} onChange={() => selection.toggle(item.noteId)} />
                  </TableCell>
                  <TableCell className="max-w-64">
                    <button type="button" className={cn('block max-w-full truncate text-left hover:underline', recv && !item.viewDt && 'font-semibold')} onClick={() => open(item)}>
                      {item.noteTitle}
                    </button>
                  </TableCell>
                  <TableCell className="max-w-40 truncate text-xs">{recv ? item.regUserInfo : (item.recvUsers ?? []).join(', ')}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{item.regDt}</TableCell>
                  {recv && <TableCell className="text-xs whitespace-nowrap">{item.viewDt}</TableCell>}
                </TableRow>
              ))}
              {!list.loading && list.items.length === 0 && <TableEmpty colSpan={columns}>{t('쪽지가 없습니다.')}</TableEmpty>}
            </TableBody>
          </Table>
          <Paginator pagination={list.pagination} onChange={list.goPage} />
        </div>
        <section aria-label={t('쪽지 내용')} className="min-w-0 rounded-md border p-4">
          {current ? <NoteDetail key={`${viewMode}-${current.noteId}`} note={current} viewMode={viewMode} /> : <p className="text-sm text-muted-foreground">{t('쪽지를 선택하세요.')}</p>}
        </section>
      </div>
    </section>
  );
}
