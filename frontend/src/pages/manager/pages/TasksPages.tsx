import type { GridFieldOption } from '@daracl/grid-react';
import type { ReactNode } from 'react';
import type { MigTask, SqlTask, TaskBase, TaskKind } from '../apis';
import type { MigSourceConfig, MigTargetConfig } from '../logic';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { GridButton, ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { History, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { NumberField, SelectField, TextareaField, TextField } from '@/common/components/form/fields';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { statusCell } from '@/common/components/grid/status';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { invalidField } from '@/http/api-result';
import { copyTask, deleteTask, executeTask, fetchMigOptions, fetchObjects, fetchTaskHistory, fetchTasks, saveTask } from '../apis';
import { HistoryTable, useDatabaseOptions } from '../components';
import { fromNameList, parseJson, parseMigSource, parseMigTarget, taskExecuteBlock, toNameList } from '../logic';

export interface KeyValue {
  key: string;
  value: string;
}

/** 파라미터(key / value) 행 편집 */
export function KeyValueEditor({ label, rows, onChange }: { label: string; rows: KeyValue[]; onChange: (rows: KeyValue[]) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1 flex w-full items-center text-sm font-medium">
        <span className="mr-auto">{label}</span>
        <Button size="sm" variant="ghost" className="h-7" onClick={() => onChange([...rows, { key: '', value: '' }])}>
          <Plus />
          {t('추가')}
        </Button>
      </legend>
      {rows.length === 0 && <p className="text-xs text-muted-foreground">{t('파라미터가 없습니다.')}</p>}
      {rows.map((row, index) => (
        <div key={index} className="flex gap-1.5">
          <Input aria-label={t('{0} {1} 이름', label, index + 1)} placeholder={t('이름')} value={row.key} onChange={(e) => onChange(rows.map((item, i) => (i === index ? { ...item, key: e.target.value } : item)))} />
          <Input aria-label={t('{0} {1} 값', label, index + 1)} placeholder={t('값')} value={row.value} onChange={(e) => onChange(rows.map((item, i) => (i === index ? { ...item, value: e.target.value } : item)))} />
          <Button size="icon" variant="ghost" aria-label={t('{0} {1} 빼기', label, index + 1)} onClick={() => onChange(rows.filter((_, i) => i !== index))}><X /></Button>
        </div>
      ))}
    </fieldset>
  );
}

function parseRows(value: string | null | undefined): KeyValue[] {
  const rows = parseJson<{ list: KeyValue[] }>(`{"list":${value || '[]'}}`, { list: [] }).list;
  return Array.isArray(rows) ? rows.map((row) => ({ key: String(row.key ?? ''), value: String(row.value ?? '') })) : [];
}

function useYnValue(value: TaskBase['useYn'] | undefined): 'Y' | 'N' {
  return value === false || value === 'N' ? 'N' : 'Y';
}

type Errors = Record<string, string | undefined>;

const TASK_TAIL_FIELDS: FormFieldDef[] = [
  { name: 'description', label: t('설명'), renderType: 'textarea' },
  { name: 'useYn', label: t('사용'), renderType: 'checkbox', listItem: { list: [{ label: t('사용'), value: 'Y' }] } },
];

/** Task 화면 공통 틀: 왼쪽 목록(grid), 오른쪽 상세(폼 / 실행 이력) */
function TaskShell<T extends TaskBase>({ kind, title, description, empty, columns, mapRow, formFields = [], renderForm, validate, toTask, fromItem = (item) => item }: {
  kind: TaskKind;
  title: string;
  description: string;
  empty: () => T;
  /** 이름 / 사용 사이에 보일 목록 열 */
  columns: GridFieldOption[];
  /** 목록 열에 보일 값 */
  mapRow?: (item: T) => Record<string, unknown>;
  /** daracl form 에 넣을 업무 필드(이름 다음) */
  formFields?: FormFieldDef[];
  /** form 으로 나타내기 어려운 부분(파라미터 행, 원본 / 대상 설정) */
  renderForm?: (form: T, update: (patch: Partial<T>) => void, errors: Errors) => ReactNode;
  validate?: (form: T) => Errors;
  toTask: (form: T) => T;
  /** 목록 항목을 폼 값으로(데이터 Mig 는 JSON 설정을 펼친다) */
  fromItem?: (item: T) => T;
}) {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const [form, setForm] = useState<T>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [tab, setTab] = useState<'form' | 'history'>('form');
  const [busy, setBusy] = useState(false);

  const fields = useMemo<FormFieldDef[]>(() => [
    { name: 'taskName', label: t('이름'), required: true, rule: { maxLength: 255 } },
    ...formFields,
    ...TASK_TAIL_FIELDS,
  ], [formFields]);

  /** form 에 넣을 값 */
  const formValues = (task: T) => Object.fromEntries(fields.map((field) => [field.name, field.name === 'useYn' ? useYnValue(task.useYn) : (task as unknown as Record<string, unknown>)[field.name!] ?? '']));

  const fill = (task: T) => {
    setForm(task);
    setErrors({});
    formRef.current?.setValues(formValues(task));
  };

  const gridFields = useMemo<GridFieldOption[]>(() => [
    { name: 'taskName', label: t('이름'), width: 160 },
    ...columns,
    { name: 'useText', label: t('사용'), width: 50, align: 'center', cellClassName: statusCell({ Y: 'good', N: 'neutral' }) },
  ], [columns]);

  const load = async (query: PageQuery) => {
    const result = await fetchTasks<T>(kind, query);
    return { ...result, list: result.list.map((item) => ({ ...item, ...mapRow?.(item), useText: useYnValue(item.useYn) })) };
  };

  const update = (patch: Partial<T>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      Object.keys(patch).forEach((key) => delete next[key]);
      return next;
    });
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      const field = invalidField(e);
      const message = (e as Error).message || t('입력 값을 확인하세요.');
      if (field && fields.some((item) => item.name === field)) {
        formRef.current?.focus(field);
        toast.error(message);
      } else if (field) {
        setErrors({ [field]: message });
      } else {
        toast.error(message);
      }
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    setTab('form');
    const values = formRef.current?.validate<Record<string, unknown>>();
    if (!values) return;
    const merged = { ...form, ...values, useYn: values.useYn === 'Y' ? 'Y' : 'N' } as T;
    const found = validate?.(merged) ?? {};
    const first = Object.keys(found).find((key) => found[key]);
    if (first) {
      setErrors(found);
      document.getElementById(`task-${first}`)?.focus();
      return;
    }
    void run(async () => {
      await saveTask(kind, toTask(merged) as unknown as SqlTask);
      toast.success(t('저장했습니다.'));
      gridRef.current?.reload();
      if (merged.taskId) setForm(merged);
      else fill(empty());
    });
  };

  /** 고른 Task 가 있어야 하는 작업 */
  const withTask = (action: (taskId: string) => Promise<void>) => () => {
    if (!form.taskId) {
      toast.info(t('목록에서 Task 를 고르세요.'));
      return;
    }
    void run(() => action(form.taskId!));
  };

  const remove = withTask(async (taskId) => {
    if (!await confirmDialog({ title: t('Task 삭제'), message: t('\'{0}\' 을 삭제할까요?', form.taskName), confirmLabel: t('삭제'), destructive: true })) return;
    await deleteTask(kind, taskId);
    toast.success(t('삭제했습니다.'));
    gridRef.current?.reload();
    fill(empty());
  });

  const copy = withTask(async (taskId) => {
    if (!await confirmDialog({ title: t('Task 복사'), message: t('\'{0}\' 을 복사할까요?', form.taskName), confirmLabel: t('복사') })) return;
    await copyTask(kind, taskId);
    toast.success(t('복사했습니다.'));
    gridRef.current?.reload();
  });

  const execute = withTask(async (taskId) => {
    // DB 연결이 사용 중지 / 삭제 상태면 실행하지 않는다(기존 화면과 같다)
    const blocked = taskExecuteBlock(form as Parameters<typeof taskExecuteBlock>[0]);
    if (blocked) {
      toast.error(blocked);
      return;
    }
    if (!await confirmDialog({ title: t('Task 실행'), message: t('\'{0}\' 을 지금 실행할까요?', form.taskName), confirmLabel: t('실행') })) return;
    await executeTask(kind, taskId);
    toast.success(t('실행했습니다. 결과는 실행 이력에서 봅니다.'));
    setTab('history');
  });

  const create = () => {
    fill(empty());
    setTab('form');
  };

  const buttons: GridButton[] = [
    { name: 'execute', label: t('실행'), icon: 'start', onClick: execute },
  ];

  return (
    <section>
      <PageHeader title={title} description={description} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <ListGrid<T>
          ref={gridRef}
          label={t('Task 목록')}
          fields={gridFields}
          load={load}
          deps={[kind]}
          searchPlaceholder={t('이름')}
          buttons={buttons}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight()}
          rowIdField="taskId"
          onRowClick={(item) => fill(fromItem({ ...item, useYn: useYnValue(item.useYn) }))}
          rowClickFields={['taskName']}
        />
        <section aria-label={t('Task 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto truncate text-base font-semibold">{form.taskId ? form.taskName : t('새 Task')}</h2>
            <Button size="sm" variant="outline" onClick={create} disabled={busy}>{t('새로 만들기')}</Button>
            {form.taskId && <Button size="sm" variant="outline" onClick={copy} disabled={busy}>{t('복사')}</Button>}
            {form.taskId && <Button size="sm" variant="outline" className="text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            <Button size="sm" onClick={save} disabled={busy}>{t('저장')}</Button>
          </div>
          <div role="tablist" aria-label={t('Task 보기')} className="flex gap-1 border-b">
            <Button role="tab" aria-selected={tab === 'form'} variant="ghost" size="sm" className={tab === 'form' ? 'border-b-2 border-primary' : ''} onClick={() => setTab('form')}>{t('설정')}</Button>
            <Button role="tab" aria-selected={tab === 'history'} variant="ghost" size="sm" disabled={!form.taskId} className={tab === 'history' ? 'border-b-2 border-primary' : ''} onClick={() => setTab('history')}>
              <History />
              {t('실행 이력')}
            </Button>
          </div>
          {tab === 'history' && form.taskId && <HistoryTable load={(query) => fetchTaskHistory(kind, form.taskId!, query)} deps={[kind, form.taskId]} />}
          {/* 이력을 보는 동안에도 입력 값을 지키려고 폼은 숨기기만 한다 */}
          <div className={tab === 'history' && form.taskId ? 'hidden' : 'flex flex-col gap-3'}>
            <DaraFormView ref={formRef} fields={fields} initialValues={formValues(form)} onSubmit={save} aria-label={t('Task 설정')} />
            {renderForm?.(form, update, errors)}
          </div>
        </section>
      </div>
    </section>
  );
}

function required(value: string | null | undefined, message: string): string | undefined {
  return value && value.trim() ? undefined : message;
}

const SQL_EMPTY = (): SqlTask => ({ taskName: '', useYn: 'Y', description: '', vconnid: '', sql: '', parameter: '[]' });
const SQL_COLUMNS: GridFieldOption[] = [{ name: 'vname', label: 'DB', width: 120 }];
const MIG_COLUMNS: GridFieldOption[] = [{ name: 'sourceText', label: t('원본'), width: 150 }, { name: 'targetText', label: t('대상'), width: 150 }];

/** SQL Task(기존 task/sqlTaskMgmt.jsp) */
export function SqlTaskPage() {
  const { databases } = useDatabaseOptions();
  const formFields = useMemo<FormFieldDef[]>(() => [
    { name: 'vconnid', label: 'DB', renderType: 'dropdown', required: true, listItem: { list: databases.map((db) => ({ label: db.vname, value: db.vconnid })) } },
    { name: 'sql', label: 'SQL', renderType: 'textarea', required: true, description: t('파라미터는 #{이름} 으로 씁니다. {{if 조건}} … {{/if}} 같은 동적 SQL, {{@fn:uuid()}} 함수를 쓸 수 있습니다(문자 치환 ${} 는 쓸 수 없음).') },
  ], [databases]);
  return (
    <TaskShell<SqlTask>
      kind="sql"
      title="SQL Task"
      description={t('정해 둔 SQL 을 실행하는 작업입니다. Task Job 에 넣어 일정에 맞춰 실행할 수 있습니다.')}
      empty={SQL_EMPTY}
      columns={SQL_COLUMNS}
      formFields={formFields}
      toTask={(form) => form}
      renderForm={(form, update) => <KeyValueEditor label={t('파라미터')} rows={parseRows(form.parameter)} onChange={(rows) => update({ parameter: JSON.stringify(rows) })} />}
    />
  );
}

interface MigForm extends MigTask {
  source: MigSourceConfig;
  target: MigTargetConfig;
}

function toMigForm(task: MigTask): MigForm {
  return { ...task, source: parseMigSource(task.sourceConfig), target: parseMigTarget(task.targetConfig) };
}

/** 데이터 Mig Task(기존 task/dataMigTaskMgmt.jsp) */
export function MigTaskPage() {
  const { databases } = useDatabaseOptions();
  const [options, setOptions] = useState<Awaited<ReturnType<typeof fetchMigOptions>> | null>(null);
  const [tables, setTables] = useState<Record<string, string[]>>({});
  // 불러오는 중인 DB(렌더마다 다시 부르지 않게)
  const pending = useRef(new Set<string>());

  useEffect(() => {
    fetchMigOptions().then(setOptions).catch(() => setOptions(null));
  }, []);

  const loadTables = (vconnid: string) => {
    if (!vconnid || tables[vconnid] || pending.current.has(vconnid)) return;
    pending.current.add(vconnid);
    fetchObjects(vconnid, 'table', '')
      .then((list) => setTables((prev) => ({ ...prev, [vconnid]: list.map((item) => item.name) })))
      .catch((e: Error) => toast.error(e.message));
  };

  const empty = (): MigForm => toMigForm({ taskName: '', useYn: 'Y', description: '', sourceVconnid: '', sourceConfig: null, targetVconnid: '', targetConfig: null });

  const tableOptions = (vconnid: string, current: string) => {
    const names = tables[vconnid] ?? [];
    return [...(current && !names.includes(current) ? [current] : []), ...names];
  };

  return (
    <TaskShell<MigForm>
      kind="data-migration"
      title={t('데이터 Mig Task')}
      description={t('원본 DB 의 테이블이나 SQL 결과를 대상 DB 테이블로 옮기는 작업입니다.')}
      empty={empty}
      fromItem={(item) => toMigForm(item)}
      columns={MIG_COLUMNS}
      mapRow={(item) => {
        const form = toMigForm(item);
        return {
          sourceText: `${item.sourceVname ?? ''} · ${form.source.sourceType === 'sql' ? 'SQL' : form.source.source}`,
          targetText: `${item.targetVname ?? ''} · ${form.target.target}`,
        };
      }}
      validate={(form) => ({
        sourceVconnid: required(form.sourceVconnid, t('원본 DB 를 고르세요.')),
        source: required(form.source.source, form.source.sourceType === 'sql' ? t('원본 SQL 을 입력하세요.') : t('원본 테이블을 고르세요.')),
        targetVconnid: required(form.targetVconnid, t('대상 DB 를 고르세요.')),
        target: required(form.target.target, t('대상 테이블을 고르세요.')),
        tableRowKey: form.target.transferType === '2' && form.target.tableRowKey.length === 0 ? t('INSERT_UPDATE 는 행 키 컬럼을 입력해야 합니다.') : undefined,
      })}
      toTask={(form) => {
        const { source, target, ...task } = form;
        return {
          ...task,
          transferType: target.transferType,
          commitCount: target.commitCount,
          sourceConfig: JSON.stringify(source.sourceType === 'sql' ? source : { ...source, readParameter: [] }),
          targetConfig: JSON.stringify(target),
        } as MigForm;
      }}
      renderForm={(form, update, errors) => {
        const setSource = (patch: Partial<MigSourceConfig>) => update({ source: { ...form.source, ...patch } } as Partial<MigForm>);
        const setTarget = (patch: Partial<MigTargetConfig>) => update({ target: { ...form.target, ...patch } } as Partial<MigForm>);
        loadTables(form.sourceVconnid);
        loadTables(form.targetVconnid);
        return (
          <>
            <fieldset className="flex flex-col gap-3 rounded-md border p-3">
              <legend className="px-1 text-sm font-semibold">{t('원본')}</legend>
              <SelectField
                id="task-sourceVconnid"
                label="DB"
                required
                value={form.sourceVconnid}
                onChange={(value) => {
                  update({ sourceVconnid: value });
                  setSource({ source: '' });
                }}
                error={errors.sourceVconnid}
              >
                <option value="">{t('선택')}</option>
                {databases.map((db) => <option key={db.vconnid} value={db.vconnid}>{db.vname}</option>)}
              </SelectField>
              <div role="radiogroup" aria-label={t('원본 유형')} className="flex gap-4 text-sm">
                {(options?.sourceTypes ?? [{ code: 'table', name: 'TABLE' }, { code: 'sql', name: 'SQL' }]).map((type) => (
                  <label key={type.code} className="flex items-center gap-1.5">
                    <input type="radio" name="sourceType" checked={form.source.sourceType === type.code} onChange={() => setSource({ sourceType: type.code as MigSourceConfig['sourceType'], source: '' })} />
                    {type.name}
                  </label>
                ))}
              </div>
              {form.source.sourceType === 'sql'
                ? (
                    <>
                      <TextareaField id="task-source" label="SQL" required value={form.source.source} onChange={(value) => setSource({ source: value })} error={errors.source} rows={6} className="font-mono" />
                      <KeyValueEditor label={t('읽기 파라미터')} rows={form.source.readParameter} onChange={(rows) => setSource({ readParameter: rows })} />
                    </>
                  )
                : (
                    <SelectField id="task-source" label={t('테이블')} required value={form.source.source} onChange={(value) => setSource({ source: value })} error={errors.source} disabled={!form.sourceVconnid}>
                      <option value="">{t('선택')}</option>
                      {tableOptions(form.sourceVconnid, form.source.source).map((name) => <option key={name} value={name}>{name}</option>)}
                    </SelectField>
                  )}
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField id="task-readType" label={t('읽기 방식')} value={form.source.readType} onChange={(value) => setSource({ readType: value as MigSourceConfig['readType'] })}>
                  {(options?.sourceReadTypes ?? [{ code: 'page', name: 'PAGING' }, { code: 'cursor', name: 'CURSOR' }]).map((type) => <option key={type.code} value={type.code}>{type.name}</option>)}
                </SelectField>
                <NumberField id="task-pageSize" label={t('한 번에 읽을 행')} value={form.source.pageSize} onChange={(value) => setSource({ pageSize: value || 1000 })} min={1} />
              </div>
              <TextField id="task-sortColumns" label={t('정렬 컬럼')} hint={t('쉼표로 나눕니다. 페이지로 읽을 때 순서를 정합니다.')} value={fromNameList(form.source.sortColumns)} onChange={(value) => setSource({ sortColumns: toNameList(value) })} />
            </fieldset>
            <fieldset className="flex flex-col gap-3 rounded-md border p-3">
              <legend className="px-1 text-sm font-semibold">{t('대상')}</legend>
              <SelectField
                id="task-targetVconnid"
                label="DB"
                required
                value={form.targetVconnid}
                onChange={(value) => {
                  update({ targetVconnid: value });
                  setTarget({ target: '' });
                }}
                error={errors.targetVconnid}
              >
                <option value="">{t('선택')}</option>
                {databases.map((db) => <option key={db.vconnid} value={db.vconnid}>{db.vname}</option>)}
              </SelectField>
              <SelectField id="task-target" label={t('테이블')} required value={form.target.target} onChange={(value) => setTarget({ target: value })} error={errors.target} disabled={!form.targetVconnid}>
                <option value="">{t('선택')}</option>
                {tableOptions(form.targetVconnid, form.target.target).map((name) => <option key={name} value={name}>{name}</option>)}
              </SelectField>
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField id="task-transferType" label={t('옮기는 방식')} value={form.target.transferType} onChange={(value) => setTarget({ transferType: value })}>
                  {(options?.transferTypes ?? []).map((type) => <option key={type.code} value={type.code}>{type.name}</option>)}
                </SelectField>
                <NumberField id="task-commitCount" label={t('커밋 단위')} value={form.target.commitCount} onChange={(value) => setTarget({ commitCount: value || 1000 })} min={1} />
              </div>
              <TextField id="task-tableRowKey" label={t('행 키 컬럼')} hint={t('INSERT_UPDATE 에서 같은 행을 찾을 컬럼. 쉼표로 나눕니다.')} value={fromNameList(form.target.tableRowKey)} onChange={(value) => setTarget({ tableRowKey: toNameList(value) })} error={errors.tableRowKey} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.target.errorIgnore} onChange={(e) => setTarget({ errorIgnore: e.target.checked })} />
                {t('오류가 나도 계속')}
              </label>
            </fieldset>
          </>
        );
      }}
    />
  );
}
