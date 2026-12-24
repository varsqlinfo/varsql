import type { GlossaryWord } from '../apis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { invalidField } from '@/http/api-result';
import { deleteGlossary, fetchGlossary, saveGlossary } from '../apis';

const GRID_FIELDS = [
  { name: 'word', label: t('용어'), width: 160 },
  { name: 'wordEn', label: t('영문'), width: 140 },
  { name: 'wordAbbr', label: t('약어'), width: 100 },
  { name: 'wordDesc', label: t('설명'), width: 260 },
];

const FORM_FIELDS: FormFieldDef[] = [
  { name: 'word', label: t('용어'), required: true, rule: { maxLength: 500 } },
  { name: 'wordEn', label: t('영문'), rule: { maxLength: 500 } },
  { name: 'wordAbbr', label: t('약어'), rule: { maxLength: 500 } },
  { name: 'wordDesc', label: t('설명'), renderType: 'textarea' },
];

/** 용어집(기존 manager/glossaryMgmt.jsp). SQL 작업 화면의 용어 검색에 쓰인다 */
export default function GlossaryPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const [current, setCurrent] = useState<GlossaryWord | null>(null);
  const [busy, setBusy] = useState(false);

  const newWord = () => {
    setCurrent(null);
    formRef.current?.reset();
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      const field = invalidField(e);
      if (field) formRef.current?.focus(field);
      toast.error((e as Error).message || t('입력 값을 확인하세요.'));
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const values = formRef.current?.validate<GlossaryWord>();
    if (!values) return;
    void run(async () => {
      await saveGlossary({ ...current, ...values, wordIdx: current?.wordIdx });
      toast.success(t('저장했습니다.'));
      gridRef.current?.reload();
      newWord();
    });
  };

  const remove = () => void run(async () => {
    if (!current?.wordIdx) {
      toast.info(t('목록에서 지울 용어를 고르세요.'));
      return;
    }
    if (!await confirmDialog({ title: t('용어 삭제'), message: t('\'{0}\' 을 삭제할까요?', current.word), confirmLabel: t('삭제'), destructive: true })) return;
    await deleteGlossary(current.wordIdx);
    toast.success(t('삭제했습니다.'));
    gridRef.current?.reload();
    newWord();
  });

  return (
    <section>
      <PageHeader title={t('용어집')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <ListGrid<GlossaryWord>
          ref={gridRef}
          label={t('용어 목록')}
          fields={GRID_FIELDS}
          load={fetchGlossary}
          searchPlaceholder={t('용어 / 영문 / 약어')}
          rowIdField="wordIdx"
          rowClickFields={['word']}
          onRowClick={(item) => {
            setCurrent(item);
            formRef.current?.setValues({ word: item.word ?? '', wordEn: item.wordEn ?? '', wordAbbr: item.wordAbbr ?? '', wordDesc: item.wordDesc ?? '' });
          }}
        />
        <section aria-label={t('용어 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto text-base font-semibold">{current?.wordIdx ? current.word : t('새 용어')}</h2>
            <Button size="sm" variant="outline" onClick={newWord} disabled={busy}>{t('새로 만들기')}</Button>
            {current?.wordIdx && <Button size="sm" variant="outline" className="text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            <Button size="sm" onClick={save} disabled={busy}>{t('저장')}</Button>
          </div>
          <DaraFormView ref={formRef} fields={FORM_FIELDS} onSubmit={save} aria-label={t('용어 입력')} />
        </section>
      </div>
    </section>
  );
}
