import type { DbType, DriverClassInfo, DriverFile, DriverForm, DriverProvider } from '../apis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { ListGridHandle } from '@/common/components/grid/ListGrid';
import { Download, FileUp, Plug, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { getContextUrl } from '@/common/utils/context-path';
import { formatFileSize } from '@/common/utils/format';
import { invalidField } from '@/http/api-result';
import { checkDriver, deleteDriver, fetchDbTypes, fetchDriver, fetchDriverClasses, fetchDrivers, newDriverForm, saveDriver } from '../apis';

type Errors = Partial<Record<keyof DriverForm | 'file', string>>;

/** 한 제공자에 올릴 수 있는 jar 수(기존 maxFiles 5) */
export const MAX_DRIVER_FILES = 5;

export function validateDriver(form: DriverForm, fileCount: number): Errors {
  const errors: Errors = {};
  if (!form.providerName.trim()) errors.providerName = t('이름을 입력하세요.');
  else if (form.providerName.length > 255) errors.providerName = t('255자 이하로 입력하세요.');
  if (!form.dbType) errors.dbType = t('DB 종류를 선택하세요.');
  if (!form.driverClass.trim()) errors.driverClass = t('드라이버 클래스를 입력하세요.');
  if (form.pathType === 'path' && !form.driverPath.trim()) errors.driverPath = t('드라이버 경로를 입력하세요.');
  if (form.pathType === 'file' && fileCount > MAX_DRIVER_FILES) errors.file = t('파일은 {0}개까지 올릴 수 있습니다.', MAX_DRIVER_FILES);
  return errors;
}

function toForm(item: DriverProvider): DriverForm {
  return {
    driverProviderId: item.driverProviderId,
    driverId: item.driverId ?? '',
    providerName: item.providerName ?? '',
    dbType: item.dbType ?? '',
    directYn: item.directYn === 'Y' ? 'Y' : 'N',
    driverClass: item.driverClass ?? '',
    pathType: item.pathType === 'path' ? 'path' : 'file',
    validationQuery: item.validationQuery ?? '',
    driverDesc: item.driverDesc ?? '',
    driverPath: item.driverPath ?? '',
  };
}

const GRID_FIELDS = [
  { name: 'providerName', label: t('이름'), width: 180 },
  { name: 'dbType', label: t('DB 종류'), width: 100 },
  { name: 'driverClass', label: t('드라이버 클래스'), width: 240 },
];

/** form 값 → DriverForm 일부 */
function fromValues(values: Record<string, unknown>): Partial<DriverForm> {
  const text = (name: string) => String(values[name] ?? '');
  const patch: Partial<DriverForm> = {
    providerName: text('providerName'),
    dbType: text('dbType'),
    directYn: values.directYn === 'Y' ? 'Y' : 'N',
    pathType: values.pathType === 'path' ? 'path' : 'file',
    validationQuery: text('validationQuery'),
    driverDesc: text('driverDesc'),
  };
  // 드라이버 클래스는 직접 입력일 때만 폼에서 읽는다. 목록에서 고를 때는 폼에 남아 있는 빈 값이 고른 클래스를 지우지 않게 한다
  if (patch.directYn === 'Y' && 'driverClass' in values) patch.driverClass = text('driverClass');
  if ('driverId' in values) patch.driverId = text('driverId');
  if ('driverPath' in values) patch.driverPath = text('driverPath');
  return patch;
}

/** JDBC 제공자(드라이버 jar) 관리(기존 admin/driverMgmt.jsp) */
export default function DriversPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const [dbTypes, setDbTypes] = useState<DbType[]>([]);
  const [driverClasses, setDriverClasses] = useState<DriverClassInfo[]>([]);
  const [form, setForm] = useState<DriverForm>(newDriverForm);
  const [savedFiles, setSavedFiles] = useState<DriverFile[]>([]);
  const [removeFileIds, setRemoveFileIds] = useState<string[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // 코드로 값을 넣는 동안에는 onChange 를 무시한다(이전 상태로 계산하지 않게)
  const syncing = useRef(false);
  const setFormValues = (values: Record<string, unknown>, clear?: boolean) => {
    syncing.current = true;
    try {
      formRef.current?.setValues(values, clear);
    } finally {
      syncing.current = false;
    }
  };

  useEffect(() => {
    fetchDbTypes().then(setDbTypes).catch(() => setDbTypes([]));
  }, []);

  useEffect(() => {
    if (!form.dbType) {
      setDriverClasses([]);
      return;
    }
    fetchDriverClasses(form.dbType).then(setDriverClasses).catch(() => setDriverClasses([]));
  }, [form.dbType]);

  // 직접 입력 / 경로 방식에 따라 필드가 바뀐다(바뀌면 폼을 다시 만들고 값은 유지)
  const fields = useMemo<FormFieldDef[]>(() => {
    // 맨 앞의 "선택" 은 daracl form 이 넣는다(직접 넣으면 두 번 나온다)
    const classOptions = [
      ...(form.driverId && !driverClasses.some((item) => item.driverId === form.driverId) ? [{ label: form.driverClass, value: form.driverId }] : []),
      ...driverClasses.map((item) => ({ label: item.dbdriver, value: item.driverId })),
    ];
    return [
      { name: 'providerName', label: t('이름'), required: true, rule: { maxLength: 255 } },
      { name: 'dbType', label: t('DB 종류'), renderType: 'dropdown', required: true, listItem: { list: dbTypes.map((item) => ({ label: item.name, value: item.name })) } },
      { name: 'directYn', label: t('드라이버 클래스'), renderType: 'checkbox', listItem: { list: [{ label: t('직접 입력'), value: 'Y' }] } },
      form.directYn === 'Y'
        // 바로 위 "직접 입력" 줄에 같은 이름이 있으므로 아래 입력 칸의 라벨은 숨긴다(검사 메시지에는 이름이 그대로 쓰인다)
        ? { name: 'driverClass', label: t('드라이버 클래스'), required: true, rule: { maxLength: 100 }, style: { labelHide: true } }
        : { name: 'driverId', label: t('드라이버 클래스'), renderType: 'dropdown', required: true, listItem: { list: classOptions }, style: { labelHide: true } },
      { name: 'pathType', label: t('JDBC 드라이버'), renderType: 'radio', listItem: { list: [{ label: t('파일 올리기'), value: 'file' }, { label: t('서버 경로'), value: 'path' }] } },
      ...(form.pathType === 'path' ? [{ name: 'driverPath', label: t('드라이버 경로'), renderType: 'textarea', required: true, description: t('서버의 jar 경로. 여러 개는 ; 로 구분') } as FormFieldDef] : []),
      { name: 'validationQuery', label: t('검사 쿼리'), rule: { maxLength: 255 } },
      { name: 'driverDesc', label: t('설명'), renderType: 'textarea' },
    ];
  }, [dbTypes, driverClasses, form.directYn, form.pathType, form.dbType, form.driverId, form.driverClass]);

  // 드라이버 목록이 늦게 와서 폼이 다시 만들어지면 고른 드라이버가 "선택" 으로 돌아간다. 목록이 바뀐 뒤 상태의 값을 다시 넣는다
  // (저장된 제공자를 열었을 때 드라이버 클래스가 비어 보이던 문제)
  useEffect(() => {
    if (form.directYn === 'Y' || !form.driverId) return;
    setFormValues({ driverId: form.driverId }, false);
    // 목록(fields)이 바뀔 때만 맞춘다
  }, [fields]);

  const reset = (next: DriverForm = newDriverForm(), files: DriverFile[] = []) => {
    setForm(next);
    setSavedFiles(files);
    setRemoveFileIds([]);
    setNewFiles([]);
    setFileError(undefined);
    setFormValues({ ...next } as unknown as Record<string, unknown>);
  };

  const open = async (item: DriverProvider) => {
    if (form.driverProviderId === item.driverProviderId) return;
    try {
      const detail = await fetchDriver(item.driverProviderId);
      reset(toForm(detail), detail.fileList ?? []);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  /** 폼 값이 바뀌면 상태에 반영. DB 종류 / 드라이버를 바꾸면 클래스와 검사 쿼리를 채운다(기존 changeDriverInfo) */
  const changeValues = (values: Record<string, unknown>) => {
    if (syncing.current) return;
    const patch = fromValues(values);
    if (patch.dbType !== form.dbType) {
      patch.driverId = '';
      if (form.directYn !== 'Y') patch.driverClass = '';
      if ('driverId' in values && values.driverId) setFormValues({ driverId: '' }, false);
    } else if (patch.driverId !== undefined && patch.driverId !== form.driverId && form.directYn !== 'Y') {
      const info = driverClasses.find((item) => item.driverId === patch.driverId);
      patch.driverClass = info?.dbdriver ?? '';
      patch.validationQuery = info?.validationQuery ?? '';
      setFormValues({ validationQuery: patch.validationQuery }, false);
    }
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const keptFiles = savedFiles.filter((file) => !removeFileIds.includes(file.fileId));
  const fileCount = keptFiles.length + newFiles.length;

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const jars = Array.from(files).filter((file) => file.name.toLowerCase().endsWith('.jar'));
    if (jars.length < files.length) toast.warning(t('jar 파일만 올릴 수 있습니다.'));
    // 같은 이름은 한 번만(기존 duplicateIgnore)
    const names = new Set([...keptFiles.map((file) => file.fileName), ...newFiles.map((file) => file.name)]);
    const added = jars.filter((file) => !names.has(file.name));
    if (fileCount + added.length > MAX_DRIVER_FILES) {
      toast.error(t('파일은 {0}개까지 올릴 수 있습니다.', MAX_DRIVER_FILES));
      return;
    }
    setNewFiles((prev) => [...prev, ...added]);
    setFileError(undefined);
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      const field = invalidField(e);
      if (field) formRef.current?.focus(field === 'driverClass' && form.directYn !== 'Y' ? 'driverId' : field);
      toast.error((e as Error).message || t('입력 값을 확인하세요.'));
    } finally {
      setBusy(false);
    }
  };

  /** 폼 검사(daracl form) + 파일 수 검사. 통과하면 저장할 값 */
  const validate = (): DriverForm | null => {
    const values = formRef.current?.validate<Record<string, unknown>>();
    if (!values) return null;
    const merged = { ...form, ...fromValues(values) };
    // 목록에서 골랐으면 클래스는 고른 드라이버의 것이다(상태에 반영되기 전에 저장을 눌러도 맞게)
    if (merged.directYn !== 'Y' && merged.driverId) {
      const info = driverClasses.find((item) => item.driverId === merged.driverId);
      if (info) merged.driverClass = info.dbdriver;
    }
    const found = validateDriver(merged, fileCount);
    setFileError(found.file);
    const first = (Object.keys(found) as (keyof typeof found)[]).find((key) => found[key]);
    if (first === 'file') {
      document.getElementById('drv-file-add')?.focus();
      return null;
    }
    if (first) {
      formRef.current?.focus(first === 'driverClass' && merged.directYn !== 'Y' ? 'driverId' : first);
      toast.error(found[first]!);
      return null;
    }
    return merged;
  };

  const save = () => {
    const merged = validate();
    if (!merged) return;
    void run(async () => {
      await saveDriver(merged, merged.pathType === 'file' ? newFiles : [], merged.pathType === 'file' ? removeFileIds : []);
      toast.success(t('저장했습니다.'));
      gridRef.current?.reload();
      if (merged.driverProviderId) {
        const detail = await fetchDriver(merged.driverProviderId);
        reset(toForm(detail), detail.fileList ?? []);
      } else {
        reset();
      }
    });
  };

  const check = () => {
    const merged = validate();
    if (!merged) return;
    void run(async () => {
      if (newFiles.length > 0 && !await confirmDialog({ title: t('드라이버 확인'), message: t('새로 고른 jar 는 저장한 뒤 확인됩니다. 저장된 파일로 확인할까요?'), confirmLabel: t('확인') })) return;
      await checkDriver(merged);
      toast.success(t('드라이버 클래스를 찾았습니다.'));
    });
  };

  const remove = () => {
    if (!form.driverProviderId) {
      toast.info(t('목록에서 지울 제공자를 고르세요.'));
      return;
    }
    void run(async () => {
      if (!await confirmDialog({ title: t('JDBC 제공자 삭제'), message: t('\'{0}\' 을 삭제할까요?\n이 제공자를 쓰는 DB 연결은 동작하지 않습니다.', form.providerName), confirmLabel: t('삭제'), destructive: true })) return;
      await deleteDriver(form.driverProviderId!);
      toast.success(t('삭제했습니다.'));
      gridRef.current?.reload();
      reset();
    });
  };

  return (
    <section>
      <PageHeader title={t('JDBC 제공자 관리')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ListGrid<DriverProvider>
          ref={gridRef}
          label={t('JDBC 제공자 목록')}
          fields={GRID_FIELDS}
          load={fetchDrivers}
          searchPlaceholder={t('이름')}
          rowIdField="driverProviderId"
          height={520}
          onRowClick={(item) => void open(item)}
          rowClickFields={['providerName']}
        />

        <section aria-label={t('JDBC 제공자 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto text-base font-semibold">{form.driverProviderId ? form.providerName || t('제공자 정보') : t('새 JDBC 제공자')}</h2>
            <Button size="sm" variant="outline" onClick={() => reset()} disabled={busy}>{t('새로 만들기')}</Button>
            {form.driverProviderId && <Button size="sm" variant="outline" className="text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            <Button size="sm" variant="outline" onClick={check} disabled={busy}>
              <Plug />
              {t('드라이버 확인')}
            </Button>
            <Button size="sm" onClick={save} disabled={busy}>{t('저장')}</Button>
          </div>
          <DaraFormView ref={formRef} fields={fields} initialValues={form as unknown as Record<string, unknown>} onSubmit={save} onChange={changeValues} aria-label={t('JDBC 제공자 입력')} />
          {form.pathType === 'file' && (
            <section aria-label={t('드라이버 파일')} className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <input
                  ref={fileRef}
                  id="drv-file"
                  type="file"
                  accept=".jar"
                  multiple
                  className="sr-only"
                  aria-describedby="drv-file-hint"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <Button id="drv-file-add" size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={fileCount >= MAX_DRIVER_FILES}>
                  <FileUp />
                  {t('jar 파일 추가')}
                </Button>
                <span id="drv-file-hint" className="text-xs text-muted-foreground">{t('jar 파일, {0}개까지 ({1}/{2})', MAX_DRIVER_FILES, fileCount, MAX_DRIVER_FILES)}</span>
              </div>
              {fileError && <p className="text-xs text-destructive">{fileError}</p>}
              <ul aria-label={t('드라이버 파일')} className="flex flex-col gap-1">
                {keptFiles.map((file) => (
                  <li key={file.fileId} className="flex items-center gap-2 rounded border px-2 py-1 text-sm">
                    <span className="min-w-0 flex-1 truncate">{file.fileName}</span>
                    <span className="text-xs text-muted-foreground">{file.displaySize ?? formatFileSize(file.fileSize)}</span>
                    <a className="inline-flex size-6 items-center justify-center rounded hover:bg-accent" href={getContextUrl(`/api/admin/driver-files/${encodeURIComponent(file.fileId)}/download`)} aria-label={t('{0} 내려받기', file.fileName)} title={t('내려받기')}><Download className="size-4" /></a>
                    <Button variant="ghost" size="icon" className="size-6" aria-label={t('{0} 빼기', file.fileName)} onClick={() => setRemoveFileIds((prev) => [...prev, file.fileId])}><X /></Button>
                  </li>
                ))}
                {newFiles.map((file) => (
                  <li key={file.name} className="flex items-center gap-2 rounded border border-dashed px-2 py-1 text-sm">
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="text-xs text-muted-foreground">{t('{0} · 저장 전', formatFileSize(file.size))}</span>
                    <Button variant="ghost" size="icon" className="size-6" aria-label={t('{0} 빼기', file.name)} onClick={() => setNewFiles((prev) => prev.filter((item) => item !== file))}><X /></Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </section>
      </div>
    </section>
  );
}
