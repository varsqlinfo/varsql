import type { GlossaryUploadError, GlossaryUploadResult, GlossaryWord } from '../apis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import { Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { invalidField } from '@/http/api-result';
import { deleteGlossary, downloadGlossaryTemplate, fetchGlossary, GLOSSARY_UPLOAD_MAX_BYTES, saveGlossary, uploadGlossary } from '../apis';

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

/** 엑셀의 열 이름(필드 → 화면 이름) */
const FIELD_LABEL: Record<string, string> = { word: t('용어'), wordEn: t('영문'), wordAbbr: t('약어'), wordDesc: t('설명') };

/** 엑셀 올리기 오류 한 줄의 문구 */
export function uploadErrorMessage(error: GlossaryUploadError): string {
  const label = FIELD_LABEL[error.field] ?? error.field;
  switch (error.code) {
    case 'REQUIRED': return t('{0}행 : {1} 을(를) 적어야 합니다.', error.row, label);
    case 'TOO_LONG': return t('{0}행 : {1} 이(가) {2}자를 넘습니다.', error.row, label, error.value);
    case 'DUPLICATE': return t('{0}행 : {1}행과 같은 용어입니다.', error.row, error.value);
    default: return t('{0}행 : {1} 값을 확인하세요.', error.row, label);
  }
}

/** 용어집(기존 manager/glossaryMgmt.jsp). SQL 작업 화면의 용어 검색에 쓰인다 */
export default function GlossaryPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const [current, setCurrent] = useState<GlossaryWord | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  /** 엑셀 올리기에서 저장하지 못한 결과(오류 목록을 보여 준다) */
  const [uploadFail, setUploadFail] = useState<GlossaryUploadResult | null>(null);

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

  const downloadTemplate = () => void run(downloadGlossaryTemplate);

  /** 엑셀 파일을 고르면 올린다. 잘못된 행이 있으면 저장하지 않고 목록을 보여 준다 */
  const upload = (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    if (!/\.xlsx?$/i.test(file.name)) {
      toast.error(t('엑셀 파일(.xlsx, .xls)만 올릴 수 있습니다.'));
      return;
    }
    if (file.size > GLOSSARY_UPLOAD_MAX_BYTES) {
      toast.error(t('파일은 {0}MB 까지 올릴 수 있습니다.', GLOSSARY_UPLOAD_MAX_BYTES / 1024 / 1024));
      return;
    }
    void run(async () => {
      const result = await uploadGlossary(file);
      if (result.errors.length > 0 || result.tooManyRows) {
        setUploadFail(result);
        return;
      }
      if (result.inserted + result.updated === 0) {
        toast.info(t('올릴 용어가 없습니다. 2행부터 적었는지 확인하세요.'));
        return;
      }
      toast.success(t('용어를 올렸습니다. 추가 {0}건, 수정 {1}건', result.inserted, result.updated));
      gridRef.current?.reload();
      newWord();
    });
  };

  return (
    <section>
      <PageHeader
        title={t('용어집')}
        actions={(
          <>
            <Button size="sm" variant="outline" onClick={downloadTemplate} disabled={busy}>
              <Download />
              {t('엑셀 템플릿')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy} title={t('같은 용어가 있으면 고치고 없으면 추가합니다.')}>
              <Upload />
              {t('엑셀 업로드')}
            </Button>
            <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" aria-label={t('올릴 엑셀 파일')} onChange={(event) => upload(event.target.files?.[0])} />
          </>
        )}
      />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <ListGrid<GlossaryWord>
          ref={gridRef}
          label={t('용어 목록')}
          fields={GRID_FIELDS}
          load={fetchGlossary}
          searchPlaceholder={t('용어 / 영문 / 약어')}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight()}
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
      <Dialog
        open={uploadFail !== null}
        title={t('엑셀 업로드 오류')}
        onClose={() => setUploadFail(null)}
        className="max-w-xl"
        footer={<Button onClick={() => setUploadFail(null)}>{t('닫기')}</Button>}
      >
        {uploadFail && (
          <div className="flex flex-col gap-2 text-sm">
            <p>{t('잘못된 행이 있어 아무것도 저장하지 않았습니다. 파일을 고친 뒤 다시 올리세요.')}</p>
            {uploadFail.tooManyRows && <p className="text-destructive">{t('한 번에 {0}행까지 올릴 수 있습니다.', 5000)}</p>}
            {uploadFail.errors.length > 0 && (
              <ul aria-label={t('오류 목록')} className="max-h-72 list-disc overflow-auto rounded-md border py-2 pr-3 pl-7">
                {uploadFail.errors.map((error, index) => <li key={index}>{uploadErrorMessage(error)}</li>)}
              </ul>
            )}
            {uploadFail.errorsTruncated && <p className="text-muted-foreground">{t('오류가 많아 앞의 {0}건만 보여 줍니다.', uploadFail.errors.length)}</p>}
          </div>
        )}
      </Dialog>
    </section>
  );
}
