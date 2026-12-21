import type { Note, NoteReply, NoteViewMode } from '../apis';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/common/components/ui/button';
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@/common/components/ui/table';
import { Textarea } from '@/common/components/ui/textarea';
import { t } from '@/common/i18n';
import { fetchBatchHistory, fetchNoteReplies, replyNote } from '../apis';

/* 쪽지 상세(쪽지함 화면과 상단 쪽지 알림에서 같이 쓴다) */

/** 사용자 쪽지인지(그 밖은 배치 실행 알림 등 시스템 쪽지) */
export function isUserNote(note: Pick<Note, 'noteType'>): boolean {
  return note.noteType === 'NOTE';
}

/** 시스템 쪽지 내용(실행 이력 JSON). 해석할 수 없으면 null */
export function parseSystemNote(content: string | null): Record<string, unknown> | null {
  if (!content) return null;
  try {
    const value = JSON.parse(content) as unknown;
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function KeyValueTable({ label, data }: { label: string; data: Record<string, unknown> }) {
  const entries = Object.entries(data);
  return (
    <Table aria-label={label} className="rounded-md border">
      <TableHeader>
        <TableRow>
          <TableHead className="w-40">{t('항목')}</TableHead>
          <TableHead>{t('값')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map(([key, value]) => (
          <TableRow key={key}>
            <TableCell className="font-mono text-xs">{key}</TableCell>
            <TableCell className="text-xs break-all whitespace-pre-wrap">{value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value)}</TableCell>
          </TableRow>
        ))}
        {entries.length === 0 && <TableEmpty colSpan={2} />}
      </TableBody>
    </Table>
  );
}

/** 쪽지 상세 */
export function NoteDetail({ note, viewMode }: { note: Note; viewMode: NoteViewMode }) {
  const [reply, setReply] = useState('');
  const [replies, setReplies] = useState<NoteReply[] | null>(null);
  const [sending, setSending] = useState(false);
  const [batchResult, setBatchResult] = useState<Record<string, unknown> | null>(null);
  const systemInfo = isUserNote(note) ? null : parseSystemNote(note.noteCont);
  const canReply = viewMode === 'recv' && isUserNote(note);

  // 받은 사용자 쪽지면 답장 목록을 불러온다. 쪽지가 바뀌면 부모가 key 로 이 컴포넌트를 새로 만든다
  useEffect(() => {
    if (!canReply) return undefined;
    let active = true;
    fetchNoteReplies(note.noteId)
      .then((list) => active && setReplies(list))
      .catch((e: Error) => active && toast.error(e.message));
    return () => {
      active = false;
    };
  }, [canReply, note.noteId]);

  const sendReply = async () => {
    if (!reply.trim()) {
      toast.error(t('답장 내용을 입력하세요.'));
      return;
    }
    setSending(true);
    try {
      await replyNote(note, reply);
      setReply('');
      toast.success(t('답장을 보냈습니다.'));
      setReplies(await fetchNoteReplies(note.noteId));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const showBatchResult = async () => {
    const histSeq = systemInfo?.histSeq;
    if (histSeq == null) return;
    try {
      setBatchResult(await fetchBatchHistory(histSeq as number));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-base font-semibold break-all">{note.noteTitle}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {viewMode === 'recv' ? t('보낸 사람 {0} · ', note.regUserInfo ?? '') : ''}
          {note.regDt}
        </p>
      </div>
      {systemInfo
        ? (
            <>
              <KeyValueTable label={t('실행 정보')} data={systemInfo} />
              {systemInfo.histSeq != null && (
                <div>
                  <Button variant="outline" size="sm" onClick={showBatchResult}>{t('실행 결과 보기')}</Button>
                </div>
              )}
              {batchResult && <KeyValueTable label={t('실행 결과')} data={batchResult} />}
            </>
          )
        : <pre className="min-h-24 rounded-md border bg-muted/40 p-3 text-sm break-all whitespace-pre-wrap">{note.noteCont}</pre>}

      {viewMode === 'send' && (
        <div>
          <h3 className="mb-1 text-sm font-medium">{t('받는 사람')}</h3>
          <ul className="max-h-32 overflow-auto rounded-md border p-2 text-sm">
            {(note.recvUsers ?? []).map((user) => <li key={user}>{user}</li>)}
          </ul>
        </div>
      )}

      {canReply && (
        <div className="flex flex-col gap-2">
          <label htmlFor="note-reply" className="text-sm font-medium">{t('답장')}</label>
          <Textarea id="note-reply" rows={4} value={reply} onChange={(e) => setReply(e.target.value)} />
          <div>
            <Button size="sm" onClick={sendReply} disabled={sending}>{sending ? t('보내는 중…') : t('답장 보내기')}</Button>
          </div>
          <h3 className="mt-2 text-sm font-medium">{t('답장 목록')}</h3>
          <ul className="divide-y rounded-md border text-sm" aria-busy={replies == null}>
            {(replies ?? []).map((item) => (
              <li key={item.noteId} className="px-3 py-2">
                <details>
                  <summary className="flex cursor-pointer gap-2">
                    <span className="min-w-0 flex-1 truncate">{item.noteCont}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{item.regDt}</span>
                  </summary>
                  <pre className="mt-2 text-sm break-all whitespace-pre-wrap">{item.noteCont}</pre>
                </details>
              </li>
            ))}
            {replies?.length === 0 && <li className="px-3 py-4 text-center text-muted-foreground">{t('답장이 없습니다.')}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
