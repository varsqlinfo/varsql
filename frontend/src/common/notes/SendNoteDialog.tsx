import type { Recipient } from './apis';
import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/common/components/form/FormField';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Input } from '@/common/components/ui/input';
import { Textarea } from '@/common/components/ui/textarea';
import { t } from '@/common/i18n';
import { searchRecipients, sendNote } from './apis';

export const NOTE_TITLE_MAX = 1000;

export interface SendNoteErrors {
  noteTitle?: string;
  recipients?: string;
}

/** 쪽지 보내기 입력 검사(서버: 제목 필수 1000자, 받는 사람 1명 이상) */
export function validateSendNote(form: { noteTitle: string; recipients: Recipient[] }): SendNoteErrors {
  const errors: SendNoteErrors = {};
  if (!form.noteTitle.trim()) errors.noteTitle = t('제목을 입력하세요.');
  else if (form.noteTitle.length > NOTE_TITLE_MAX) errors.noteTitle = t('제목은 {0}자 이하로 입력하세요.', NOTE_TITLE_MAX);
  if (form.recipients.length === 0) errors.recipients = t('받는 사람을 추가하세요.');
  return errors;
}

/** 기본 제목: 'yyyy-MM-dd HH:mm_title'(기존 SQL 보내기와 같음) */
export function defaultNoteTitle(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}_title`;
}

function recipientLabel(item: Recipient): string {
  return `${item.uname}(${item.uid})`;
}

interface SendNoteDialogProps {
  open: boolean;
  onClose: () => void;
  /** 처음 내용(SQL 보내기면 편집기의 SQL) */
  initialContent?: string;
}

/** 쪽지 보내기(기존 SQL 화면의 'SQL 보내기' 대화상자) */
export function SendNoteDialog({ open, onClose, initialContent = '' }: SendNoteDialogProps) {
  return open ? <SendNoteForm onClose={onClose} initialContent={initialContent} /> : null;
}

function SendNoteForm({ onClose, initialContent }: { onClose: () => void; initialContent: string }) {
  const [noteTitle, setNoteTitle] = useState(() => defaultNoteTitle());
  const [noteCont, setNoteCont] = useState(initialContent);
  const [keyword, setKeyword] = useState('');
  const [found, setFound] = useState<Recipient[] | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [errors, setErrors] = useState<SendNoteErrors>({});
  const [sending, setSending] = useState(false);
  const [searching, setSearching] = useState(false);

  useEffect(() => setErrors({}), [noteTitle, recipients]);

  const search = async () => {
    const value = keyword.trim();
    if (!value) {
      toast.error(t('이름 또는 아이디를 입력하세요.'));
      return;
    }
    setSearching(true);
    try {
      setFound(await searchRecipients(value));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSearching(false);
    }
  };

  const add = (item: Recipient) => {
    setRecipients((list) => (list.some((value) => value.viewid === item.viewid) ? list : [...list, item]));
  };

  const submit = async () => {
    const result = validateSendNote({ noteTitle, recipients });
    setErrors(result);
    if (Object.keys(result).length > 0) return;
    setSending(true);
    try {
      await sendNote({ noteTitle: noteTitle.trim(), noteCont, recipients });
      toast.success(t('쪽지를 보냈습니다.'));
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog
      open
      title={t('쪽지 보내기')}
      onClose={onClose}
      className="max-w-3xl"
      initialFocusId="send-note-search"
      footer={(
        <>
          <Button variant="outline" onClick={onClose}>{t('취소')}</Button>
          <Button onClick={submit} disabled={sending}>{sending ? t('보내는 중…') : t('보내기')}</Button>
        </>
      )}
    >
      <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
        <section aria-label={t('받는 사람')} className="flex flex-col gap-2">
          <form
            className="flex gap-1"
            onSubmit={(event) => {
              event.preventDefault();
              void search();
            }}
          >
            <Input id="send-note-search" aria-label={t('받는 사람 검색')} placeholder={t('이름 / 아이디')} value={keyword} onChange={(e) => setKeyword(e.target.value)} />
            <Button type="submit" variant="outline" size="icon" aria-label={t('검색')} disabled={searching}>
              <Search />
            </Button>
          </form>
          <ul aria-label={t('검색 결과')} aria-busy={searching} className="h-40 overflow-auto rounded-md border text-sm">
            {(found ?? []).map((item) => {
              const added = recipients.some((value) => value.viewid === item.viewid);
              return (
                <li key={item.viewid}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-muted disabled:opacity-50"
                    disabled={added}
                    aria-label={t('{0} 추가', recipientLabel(item))}
                    onClick={() => add(item)}
                  >
                    <span className="min-w-0 flex-1 truncate">{recipientLabel(item)}</span>
                    {item.deptNm && <span className="shrink-0 text-xs text-muted-foreground">{item.deptNm}</span>}
                  </button>
                </li>
              );
            })}
            {found == null && <li className="px-2 py-4 text-center text-muted-foreground">{t('사용자를 검색하세요.')}</li>}
            {found?.length === 0 && <li className="px-2 py-4 text-center text-muted-foreground">{t('검색 결과가 없습니다.')}</li>}
          </ul>
          <div>
            <h3 className="mb-1 text-sm font-medium">
              {t('받는 사람{0}', ' ')}
              <span className="text-muted-foreground">{recipients.length}</span>
            </h3>
            <ul aria-label={t('받는 사람 목록')} aria-describedby={errors.recipients ? 'send-note-recipients-error' : undefined} className="flex max-h-28 flex-wrap gap-1 overflow-auto">
              {recipients.map((item) => (
                <li key={item.viewid} className="flex items-center gap-1 rounded-md border bg-muted/40 py-0.5 pr-0.5 pl-2 text-xs">
                  {recipientLabel(item)}
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-muted"
                    aria-label={t('{0} 빼기', recipientLabel(item))}
                    onClick={() => setRecipients((list) => list.filter((value) => value.viewid !== item.viewid))}
                  >
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
            {errors.recipients && <p id="send-note-recipients-error" className="mt-1 text-xs text-destructive">{errors.recipients}</p>}
          </div>
        </section>
        <div className="flex min-w-0 flex-col gap-3">
          <FormField id="send-note-title" label={t('제목')} required error={errors.noteTitle}>
            {(props) => <Input {...props} value={noteTitle} maxLength={NOTE_TITLE_MAX} onChange={(e) => setNoteTitle(e.target.value)} />}
          </FormField>
          <FormField id="send-note-content" label={t('내용')}>
            {(props) => <Textarea {...props} rows={12} className="font-mono" value={noteCont} onChange={(e) => setNoteCont(e.target.value)} />}
          </FormField>
        </div>
      </div>
    </Dialog>
  );
}
