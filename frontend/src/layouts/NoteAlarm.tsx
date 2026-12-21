import type { Note } from '@/pages/user/preferences/apis';
import { Bell, BellDot } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { useNoteAlarm } from '@/common/notes/store';
import { cn } from '@/common/utils/cn';
import { markNoteViewed } from '@/pages/user/preferences/apis';
import { NoteDetail } from '@/pages/user/preferences/components/NoteDetail';

/** 상단 쪽지 알림(기존 header.jsp 의 종 아이콘 + 쪽지 대화상자) */
export function NoteAlarm({ openInNewTab }: { openInNewTab: boolean }) {
  const notes = useNoteAlarm((state) => state.notes);
  const arrived = useNoteAlarm((state) => state.arrived);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Note | null>(null);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const count = notes.length;

  useEffect(() => {
    useNoteAlarm.getState().refresh().catch(() => undefined);
    return () => useNoteAlarm.getState().reset();
  }, []);

  // 목록 밖을 누르면 닫는다
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      useNoteAlarm.getState().acknowledge();
      useNoteAlarm.getState().refresh().catch((e: Error) => toast.error(e.message));
    }
  };

  const view = async (note: Note) => {
    setOpen(false);
    setDetail(note);
    try {
      await markNoteViewed(note.noteId);
      useNoteAlarm.getState().removeNote(note.noteId);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const label = count > 0 ? t('새 쪽지 {0}개', count) : t('새 쪽지 없음');

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <Button variant="ghost" size="icon" aria-label={label} title={label} aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        {count > 0 ? <BellDot className={cn(arrived && 'animate-pulse text-primary')} /> : <Bell />}
      </Button>
      {count > 0 && (
        <span aria-hidden="true" className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-destructive px-1 text-center text-[10px] leading-4 text-white">
          {count > 99 ? '99+' : count}
        </span>
      )}
      {open && (
        <div id={panelId} role="region" aria-label={t('새 쪽지')} className="absolute top-full right-0 z-30 mt-1 w-80 rounded-md border bg-background shadow-lg">
          <ul className="max-h-80 divide-y overflow-auto text-sm">
            {notes.map((note) => (
              <li key={note.noteId}>
                <button type="button" className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-muted" onClick={() => void view(note)}>
                  <span className="truncate font-medium">{note.noteTitle}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {note.regUserInfo ?? ''}
                    {' · '}
                    {note.regDt}
                  </span>
                </button>
              </li>
            ))}
            {count === 0 && <li className="px-3 py-6 text-center text-muted-foreground">{t('새 쪽지가 없습니다.')}</li>}
          </ul>
          <div className="border-t px-3 py-2 text-right text-xs">
            <Link
              to="/user/preferences/notes"
              target={openInNewTab ? '_blank' : undefined}
              className="text-primary hover:underline"
              onClick={() => setOpen(false)}
            >
              {t('쪽지함 열기')}
              {openInNewTab && <span className="sr-only">{t('(새 탭에서 열림)')}</span>}
            </Link>
          </div>
        </div>
      )}
      <Dialog open={detail != null} title={t('쪽지')} onClose={() => setDetail(null)} className="max-w-2xl">
        {detail && <NoteDetail key={detail.noteId} note={detail} viewMode="recv" />}
      </Dialog>
    </div>
  );
}
