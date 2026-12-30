import type { GridFieldOption } from '@daracl/grid-react';
import type { ContentTemplate, ContentTemplateForm, ContentTemplatePreview } from '../apis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { invalidField } from '@/http/api-result';
import { htmlPreviewDocument } from '@/pages/database/workspace/tools/ValuePreviewDialog';
import { deleteContentTemplate, fetchContentTemplate, fetchContentTemplates, newContentTemplateForm, previewContentTemplate, saveContentTemplate } from '../apis';

type Errors = Partial<Record<keyof ContentTemplateForm, string>>;

/** 로그인 추가 인증(OTP) 메일의 템플릿 ID. 이 ID 로 등록하면 기본 문구 대신 쓴다 */
export const OTP_EMAIL_TEMPLATE_ID = 'otpEmailSend';

/** 템플릿에 쓰는 변수 표기(${이름}) */
const variable = (name: string) => `$${'{'}${name}}`;
const OTP_CODE = variable('otpCode');

const TYPE_LIST = [{ label: 'TEXT', value: 'TEXT' }, { label: 'HTML', value: 'HTML' }];
const YN_LIST = [{ label: 'Y', value: 'Y' }, { label: 'N', value: 'N' }];

/** 서버(ContentTemplateRequestDTO)와 같은 규칙 */
export function validateContentTemplate(form: ContentTemplateForm): Errors {
  const errors: Errors = {};
  const id = form.templateId.trim();
  if (!id) errors.templateId = t('템플릿 ID 를 입력하세요.');
  else if (id.length > 512) errors.templateId = t('{0}자 이하로 입력하세요.', 512);
  else if (!/^[\w-]+$/.test(id)) errors.templateId = t('ID 는 영문, 숫자, -, _ 만 쓸 수 있습니다.');
  if (!form.templateName.trim()) errors.templateName = t('이름을 입력하세요.');
  else if (form.templateName.length > 255) errors.templateName = t('{0}자 이하로 입력하세요.', 255);
  if (form.sendSubject.length > 512) errors.sendSubject = t('{0}자 이하로 입력하세요.', 512);
  if (form.sendUser.length > 512) errors.sendUser = t('{0}자 이하로 입력하세요.', 512);
  if (form.templateDesc.length > 2000) errors.templateDesc = t('{0}자 이하로 입력하세요.', 2000);
  if (!form.templateCont.trim()) errors.templateCont = t('본문을 입력하세요.');
  // OTP 메일은 본문에 코드가 없으면 보낼 수 없다(서버는 이 경우 기본 문구로 보낸다)
  else if (id === OTP_EMAIL_TEMPLATE_ID && !form.templateCont.includes(OTP_CODE)) errors.templateCont = t('OTP 메일 본문에는 {0} 가 있어야 합니다.', OTP_CODE);
  return errors;
}

function toForm(item: ContentTemplate): ContentTemplateForm {
  return {
    templateId: item.templateId,
    templateName: item.templateName ?? '',
    templateType: item.templateType === 'HTML' ? 'HTML' : 'TEXT',
    templateCont: item.templateCont ?? '',
    templateDesc: item.templateDesc ?? '',
    sendUser: item.sendUser ?? '',
    sendSubject: item.sendSubject ?? '',
    useYn: item.useYn === 'N' ? 'N' : 'Y',
  };
}

function fromValues(values: Record<string, unknown>): ContentTemplateForm {
  const text = (name: string) => String(values[name] ?? '');
  return {
    templateId: text('templateId').trim(),
    templateName: text('templateName'),
    templateType: values.templateType === 'HTML' ? 'HTML' : 'TEXT',
    templateCont: text('templateCont'),
    templateDesc: text('templateDesc'),
    sendUser: text('sendUser'),
    sendSubject: text('sendSubject'),
    useYn: values.useYn === 'N' ? 'N' : 'Y',
  };
}

type Row = ContentTemplate & { useText: string };

const GRID_FIELDS: GridFieldOption[] = [
  { name: 'templateName', label: t('이름'), width: 170 },
  { name: 'templateId', label: 'ID', width: 140 },
  { name: 'templateType', label: t('형식'), width: 60, align: 'center' },
  { name: 'useText', label: t('사용'), width: 50, align: 'center' },
];

/** 내용 템플릿 관리(새 기능): 메일 제목 · 본문 템플릿. 지금은 로그인 추가 인증(OTP) 메일이 쓴다 */
export default function ContentTemplatesPage() {
  const formRef = useRef<DaraFormHandle>(null);
  const [items, setItems] = useState<Row[]>([]);
  const [form, setForm] = useState<ContentTemplateForm>(newContentTemplateForm);
  /** 수정 중인 템플릿 ID(새로 만들 때는 빈 값) */
  const [editId, setEditId] = useState('');
  const [preview, setPreview] = useState<(ContentTemplatePreview & { html: boolean }) | null>(null);
  const [busy, setBusy] = useState(false);

  const isEdit = !!editId;
  const fields = useMemo<FormFieldDef[]>(() => [
    { name: 'templateId', label: t('템플릿 ID'), required: true, disabled: isEdit, rule: { maxLength: 512 }, description: t('영문, 숫자, -, _ (OTP 메일은 otpEmailSend)') },
    { name: 'templateName', label: t('이름'), required: true, rule: { maxLength: 255 } },
    { name: 'templateType', label: t('형식'), renderType: 'radio', listItem: { list: TYPE_LIST } },
    { name: 'sendSubject', label: t('메일 제목'), rule: { maxLength: 512 }, description: t('비우면 기본 제목을 씁니다.') },
    { name: 'sendUser', label: t('보내는 사람'), rule: { maxLength: 512 }, description: t('비우면 메일 서버 설정의 주소를 씁니다.') },
    { name: 'templateCont', label: t('본문'), required: true, renderType: 'textarea', description: t('{0} : 인증 코드, {1} : 유효 시간(분)', OTP_CODE, variable('expiresMinutes')) },
    { name: 'useYn', label: t('사용 여부'), renderType: 'radio', listItem: { list: YN_LIST }, description: t('N 이면 기본 문구로 보냅니다.') },
    { name: 'templateDesc', label: t('설명'), renderType: 'textarea', rule: { maxLength: 2000 } },
  ], [isEdit]);

  const reload = useCallback(async () => {
    try {
      setItems((await fetchContentTemplates()).map((item) => ({ ...item, useText: item.useYn === 'N' ? 'N' : 'Y' })));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const reset = (next: ContentTemplateForm = newContentTemplateForm(), id = '') => {
    setForm(next);
    setEditId(id);
    formRef.current?.setValues({ ...next });
    formRef.current?.setDisabled('templateId', !!id);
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

  const open = (item: ContentTemplate) => void run(async () => {
    reset(toForm(await fetchContentTemplate(item.templateId)), item.templateId);
  });

  /** 화면 값. 잠긴 ID 칸은 값이 빠질 수 있어 수정 중인 ID 로 채운다 */
  const current = (): ContentTemplateForm => {
    const value = fromValues(formRef.current?.values<Record<string, unknown>>() ?? { ...form });
    return isEdit ? { ...value, templateId: editId } : value;
  };

  const save = () => {
    const merged = current();
    const found = validateContentTemplate(merged);
    const first = (Object.keys(found) as (keyof Errors)[])[0];
    if (first) {
      formRef.current?.focus(first);
      toast.error(found[first]!);
      return;
    }
    void run(async () => {
      const saved = await saveContentTemplate(merged, !isEdit);
      toast.success(t('저장했습니다.'));
      await reload();
      reset(toForm(saved), saved.templateId);
    });
  };

  const remove = () => void run(async () => {
    if (!await confirmDialog({ title: t('템플릿 삭제'), message: t('\'{0}\' 템플릿을 삭제할까요?\n삭제하면 기본 문구로 보냅니다.', form.templateName || editId), confirmLabel: t('삭제'), destructive: true })) return;
    await deleteContentTemplate(editId);
    toast.success(t('삭제했습니다.'));
    await reload();
    reset();
  });

  const showPreview = () => void run(async () => {
    const value = current();
    setPreview({ ...await previewContentTemplate(value.sendSubject, value.templateCont), html: value.templateType === 'HTML' });
  });

  return (
    <section>
      <PageHeader title={t('내용 템플릿 관리')} description={t('메일 제목과 본문의 템플릿을 관리합니다. 로그인 추가 인증(OTP) 메일은 ID 가 otpEmailSend 인 템플릿을 쓰고, 없으면 기본 문구로 보냅니다.')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <ListGrid<Row>
          label={t('템플릿 목록')}
          fields={GRID_FIELDS}
          items={items}
          rowIdField="templateId"
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight({ footer: false })}
          onRowClick={open}
          rowClickFields={['templateName']}
        />

        <section aria-label={t('템플릿 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto text-base font-semibold">{isEdit ? form.templateName || editId : t('새 템플릿')}</h2>
            <Button size="sm" variant="outline" onClick={() => reset()} disabled={busy}>{t('새로 만들기')}</Button>
            <Button size="sm" variant="outline" onClick={showPreview} disabled={busy}>{t('미리보기')}</Button>
            {isEdit && <Button size="sm" variant="outline" className="text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            <Button size="sm" onClick={save} disabled={busy}>{t('저장')}</Button>
          </div>
          <DaraFormView ref={formRef} fields={fields} initialValues={{ ...form }} onSubmit={save} aria-label={t('템플릿 입력')} />
        </section>
      </div>

      <Dialog open={!!preview} title={t('템플릿 미리보기')} onClose={() => setPreview(null)} footer={<Button onClick={() => setPreview(null)}>{t('닫기')}</Button>}>
        {preview && (
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-xs text-muted-foreground">
              {t('예시 값으로 채운 결과입니다.')}
              {` (${Object.entries(preview.variables).map(([name, value]) => `${name}=${String(value)}`).join(', ')})`}
            </p>
            <div>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">{t('메일 제목')}</h3>
              <p data-testid="template-preview-subject" className="rounded-md border px-3 py-2">{preview.subject || t('(기본 제목)')}</p>
            </div>
            <div>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">{t('본문')}</h3>
              {preview.html
                ? <iframe title={t('본문 미리보기')} sandbox="" srcDoc={htmlPreviewDocument(preview.content)} className="h-64 w-full rounded-md border bg-white" />
                : <pre data-testid="template-preview-content" className="max-h-64 overflow-auto rounded-md border px-3 py-2 font-sans whitespace-pre-wrap">{preview.content}</pre>}
            </div>
          </div>
        )}
      </Dialog>
    </section>
  );
}
