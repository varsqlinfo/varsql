import type { AnswerFilter, QnaItem } from '../apis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { statusCell } from '@/common/components/grid/status';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { answerQna, fetchQnaList } from '../apis';

const FILTERS = [{ value: 'ALL', label: t('전체') }, { value: 'N', label: t('답변 전') }, { value: 'Y', label: t('답변 완료') }];

type GridQna = QnaItem & { writer: string; answerText: string };

const GRID_FIELDS = [
  { name: 'title', label: t('제목'), width: 220 },
  { name: 'writer', label: t('작성자'), width: 100 },
  { name: 'regDt', label: t('작성일'), width: 130 },
  { name: 'answerText', label: t('답변'), width: 60, align: 'center' as const, cellClassName: statusCell({ 완료: 'good', 대기: 'warning' }) },
];

const ANSWER_FORM: FormFieldDef[] = [
  { name: 'answer', label: t('답변'), renderType: 'textarea', required: true, rule: { maxLength: 2000 } },
];

/** Q&A 관리(기존 manager/qnaMgmt.jsp): 문의 답변 */
export default function QnaMgmtPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const [filter, setFilter] = useState<AnswerFilter>('ALL');
  const [current, setCurrent] = useState<QnaItem | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async (query: PageQuery) => {
    const result = await fetchQnaList(query, filter);
    return { ...result, list: result.list.map((item) => ({ ...item, writer: item.regInfo?.viewName ?? item.regInfo?.uname ?? '', answerText: item.answer ? t('완료') : t('대기') })) };
  };

  const save = async () => {
    if (!current) return;
    const values = formRef.current?.validate<{ answer: string }>();
    if (!values) return;
    setBusy(true);
    try {
      await answerQna(current, values.answer);
      toast.success(t('답변을 저장했습니다.'));
      gridRef.current?.reload();
      setCurrent({ ...current, answer: values.answer });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <PageHeader title={t('Q&A 관리')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <ListGrid<GridQna>
          ref={gridRef}
          label={t('문의 목록')}
          fields={GRID_FIELDS}
          load={load}
          deps={[filter]}
          dropdowns={[{ name: 'answerFilter', label: t('답변'), width: 110, options: FILTERS, value: filter, onChange: (value) => setFilter(value as AnswerFilter) }]}
          searchPlaceholder={t('제목 / 내용')}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight()}
          rowIdField="qnaid"
          onRowClick={setCurrent}
          rowClickFields={['title']}
        />
        <section aria-label={t('문의 내용')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          {current
            ? (
                <>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-semibold break-all">{current.title}</h2>
                      <p className="text-xs text-muted-foreground">{[current.regInfo?.viewName, current.regDt].filter(Boolean).join(' · ')}</p>
                    </div>
                    <Button size="sm" onClick={() => void save()} disabled={busy}>{t('답변 저장')}</Button>
                  </div>
                  <div className="rounded bg-muted p-3 text-sm whitespace-pre-wrap">{current.question}</div>
                  <DaraFormView key={current.qnaid} ref={formRef} fields={ANSWER_FORM} initialValues={{ answer: current.answer ?? '' }} aria-label={t('답변 입력')} />
                </>
              )
            : <p className="text-sm text-muted-foreground">{t('문의를 선택하세요.')}</p>}
        </section>
      </div>
    </section>
  );
}
