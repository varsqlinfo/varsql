import type { FormEvent } from 'react';
import type { Qna, QnaForm, QnaScope } from './apis';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { FormField } from '@/common/components/form/FormField';
import { Paginator } from '@/common/components/Paginator';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Textarea } from '@/common/components/ui/textarea';
import { usePagedList } from '@/common/hooks/usePagedList';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { firstError, hasErrors, lengthBetween, required } from '@/common/utils/validate';
import { ApiError, ResultCode } from '@/http/api-result';
import { FormAlert } from '@/layouts/AuthLayout';
import { createQna, deleteQna, fetchQnaList, updateQna } from './apis';

type Errors = Partial<Record<keyof QnaForm, string>>;

const EMPTY: QnaForm = { title: '', question: '' };

/** 입력 검사(서버 QnARequesetDTO 와 같다) */
export function validateQna(form: QnaForm): Errors {
  return {
    title: firstError(required(form.title), lengthBetween(form.title, 0, 250)),
    question: firstError(required(form.question), lengthBetween(form.question, 0, 2000)),
  };
}

/**
 * 문의 목록 + 작성 / 수정(기존 preferences/qna.jsp, guest/guestMain.jsp).
 * 본인이 쓴 문의만 보이고, 답변이 달린 문의는 삭제할 수 없다.
 */
export function QnaBoard({ scope }: { scope: QnaScope }) {
  const list = usePagedList((query) => fetchQnaList(scope, query), [scope]);
  const [selected, setSelected] = useState<Qna | null>(null);
  const [form, setForm] = useState<QnaForm>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const select = (item: Qna | null) => {
    setSelected(item);
    setForm(item ? { title: item.title, question: item.question } : EMPTY);
    setErrors({});
  };

  const change = (field: keyof QnaForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const value = { title: form.title.trim(), question: form.question };
    const next = validateQna(value);
    setErrors(next);
    if (hasErrors(next)) return;
    setSaving(true);
    try {
      if (selected) {
        await updateQna(scope, selected.qnaid, value);
        setSelected({ ...selected, ...value });
        toast.success(t('저장했습니다.'));
      } else {
        await createQna(scope, value);
        select(null);
        toast.success(t('문의를 등록했습니다.'));
      }
      list.reload();
    } catch (e) {
      if (e instanceof ApiError && e.resultCode === ResultCode.DATA_NOT_VALID && (e.body?.item === 'title' || e.body?.item === 'question')) {
        setErrors({ [e.body.item]: e.message });
      } else {
        toast.error((e as Error).message);
      }
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!selected) return;
    if (!await confirmDialog({ title: t('문의 삭제'), message: t('\'{0}\' 문의를 삭제할까요?', selected.title), confirmLabel: t('삭제'), destructive: true })) return;
    try {
      await deleteQna(scope, selected.qnaid);
      select(null);
      list.reload();
      toast.success(t('삭제했습니다.'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const answered = selected != null && selected.answerYn !== 'N';

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <section aria-label={t('문의 목록')} className="flex min-w-0 flex-col gap-2">
        <form
          role="search"
          className="flex gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            list.search();
          }}
        >
          <Input aria-label={t('문의 검색')} placeholder={t('제목 / 내용 검색')} value={list.keyword} onChange={(e) => list.setKeyword(e.target.value)} />
          <Button type="submit" variant="outline" size="icon" aria-label={t('검색')}><Search /></Button>
        </form>
        {list.error && <FormAlert type="error">{list.error}</FormAlert>}
        <ul className="divide-y rounded-md border" aria-busy={list.loading}>
          {list.items.map((item) => (
            <li key={item.qnaid}>
              <button
                type="button"
                aria-current={selected?.qnaid === item.qnaid ? 'true' : undefined}
                className={cn('flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent', selected?.qnaid === item.qnaid && 'bg-accent')}
                onClick={() => select(item)}
              >
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                {item.answerYn !== 'N' && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] text-primary">{t('답변')}</span>}
                <span className="shrink-0 text-xs text-muted-foreground">{item.regDt}</span>
              </button>
            </li>
          ))}
          {!list.loading && list.items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">{t('문의가 없습니다.')}</li>}
        </ul>
        <Paginator pagination={list.pagination} onChange={list.goPage} />
      </section>

      <section aria-label={selected ? t('문의 수정') : t('새 문의')} className="min-w-0">
        <form className="flex flex-col gap-3" onSubmit={onSubmit} noValidate>
          <div className="flex items-center gap-2">
            <h2 className="mr-auto text-base font-semibold">{selected ? t('문의 내용') : t('새 문의')}</h2>
            {selected && <Button variant="outline" size="sm" onClick={() => select(null)}>{t('새 문의')}</Button>}
            {selected && !answered && <Button variant="outline" size="sm" onClick={onDelete}>{t('삭제')}</Button>}
            <Button type="submit" size="sm" disabled={saving}>{saving ? t('저장 중…') : t('저장')}</Button>
          </div>
          <FormField id={`qna-${scope}-title`} label={t('제목')} required error={errors.title}>
            {(aria) => <Input {...aria} name="title" value={form.title} onChange={(e) => change('title', e.target.value)} />}
          </FormField>
          <FormField id={`qna-${scope}-question`} label={t('질문')} required error={errors.question}>
            {(aria) => <Textarea {...aria} name="question" rows={6} value={form.question} onChange={(e) => change('question', e.target.value)} />}
          </FormField>
          {selected && (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-sm font-medium">
                {t('답변')}
                {selected.answerDt && <span className="ml-2 text-xs font-normal text-muted-foreground">{selected.answerDt}</span>}
              </h3>
              <pre className="max-h-60 min-h-16 overflow-auto rounded-md border bg-muted/40 p-3 text-sm whitespace-pre-wrap">
                {selected.answer || t('아직 답변이 없습니다.')}
              </pre>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
