import type { GridFieldOption } from '@daracl/grid-react';
import type { ReactNode } from 'react';
import type { Job, JobControl, JobDetail, JobKind, ManagedDatabase, ObjectTypeInfo, TaskBase } from '../apis';
import type { DataBackupData, DdlBackupData, TaskJobData } from '../logic';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { GridButton, ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { History } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { SelectField } from '@/common/components/form/fields';
import { ADMIN_PAGE_SIZE, ADMIN_ROW_HEIGHT, adminGridHeight } from '@/common/components/grid/gridHeight';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { statusCell, TRIGGER_STATE_TONES } from '@/common/components/grid/status';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { TransferList } from '@/common/components/TransferList';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { formatDateTime } from '@/common/utils/format';
import { invalidField } from '@/http/api-result';
import { controlJob, deleteJob, fetchBackupSchemas, fetchBackupTables, fetchJobDetail, fetchJobHistory, fetchJobs, fetchJobTasks, fetchObjectTypes, saveJob } from '../apis';
import { HistoryTable, useDatabaseOptions } from '../components';
import { CronBuilderDialog, cronFieldValidator } from '../CronBuilderDialog';
import { DATA_EXPORT_TYPES, parseDataBackup, parseDdlBackup, parseTaskJob } from '../logic';

type Errors = Record<string, string | undefined>;

const TRIGGER_FIELDS = [
  { name: 'triggerState', label: t('상태'), width: 90, cellClassName: statusCell(TRIGGER_STATE_TONES, 'neutral') },
  { name: 'nextText', label: t('다음 실행'), width: 140 },
  { name: 'prevText', label: t('지난 실행'), width: 140 },
];

/** cron 입력 칸 찾기(daracl form custom renderer 의 행 안) */
function cronInput(row: HTMLElement) {
  return row.querySelector<HTMLInputElement>('input[name="df_cronExpression"]');
}

/**
 * 실행 주기: 직접 입력 + "주기 설정" 버튼(@daracl/cron-builder 대화상자).
 * daracl form 의 custom renderer 로 입력 칸과 버튼을 한 줄에 둔다(버튼은 JobShell 이 위임 click 으로 받는다).
 */
const CRON_FIELD = {
  name: 'cronExpression',
  label: t('실행 주기(cron)'),
  required: true,
  renderType: 'custom',
  description: t('Quartz 형식: 초 분 시 일 월 요일 [년]. 예: 0 0 3 * * ? (매일 03시). 주기 설정에서 골라 넣을 수 있습니다.'),
  validator: cronFieldValidator,
  trustedTemplate: true,
  template: t('<div class="flex gap-1.5"><input type="text" name="df_cronExpression" class="df-form-field df-text min-w-0 flex-1 font-mono" placeholder="0 0 3 * * ?" autocomplete="off" spellcheck="false" aria-label="실행 주기(cron)"><button type="button" data-cron-open class="shrink-0 rounded-md border bg-background px-3 text-sm hover:bg-accent">주기 설정</button></div>'),
  renderer: {
    getValue: (_field: unknown, row: HTMLElement) => cronInput(row)?.value.trim() ?? '',
    setValue(value: unknown, _field: unknown, row: HTMLElement) {
      const input = cronInput(row);
      if (input) input.value = String(value ?? '');
    },
    focus: (_field: unknown, row: HTMLElement) => cronInput(row)?.focus(),
  },
} as unknown as FormFieldDef;

/** 일정 작업 공통 틀: 목록(실행 / 멈춤 / 다시 시작) + 상세(폼 / 트리거 / 실행 이력) */
function JobShell<D>({ kind, title, description, parse, emptyData, dataFields = [], renderForm, validate, serialize, showDb = true, databases, resetOnDbChange, system = false }: {
  kind: JobKind;
  title: string;
  description: string;
  parse: (value: string | null | undefined) => D;
  emptyData: () => D;
  /** jobData 안에서 daracl form 으로 받는 단순 값(이름이 D 의 키) */
  dataFields?: FormFieldDef[];
  /** form 으로 나타내기 어려운 부분(스키마 / 테이블 고르기 등) */
  renderForm: (job: Job, data: D, setData: (patch: Partial<D>) => void, errors: Errors) => ReactNode;
  validate: (job: Job, data: D) => Errors;
  serialize: (data: D) => string;
  showDb?: boolean;
  databases: ManagedDatabase[];
  /** DB 를 바꿨을 때 비울 설정(이전 DB 의 스키마 / 테이블이 남지 않게) */
  resetOnDbChange?: () => Partial<D>;
  /** 시스템이 등록한 일정: 만들거나 지우지 않고 주기와 설명만 고친다 */
  system?: boolean;
}) {
  const gridRef = useRef<ListGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  const empty = (): Job => ({ jobName: '', vconnid: showDb ? '' : 'task', jobData: null, jobDescription: '', cronExpression: '' });
  const [job, setJob] = useState<Job>(empty);
  const [data, setDataState] = useState<D>(emptyData);
  const [detail, setDetail] = useState<JobDetail | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [tab, setTab] = useState<'form' | 'history'>('form');
  const [busy, setBusy] = useState(false);
  const [cronOpen, setCronOpen] = useState(false);
  /** 지금 폼에 채운 DB(사용자가 바꾼 것인지 가린다) */
  const vconnidRef = useRef(job.vconnid);
  /** 코드로 값을 넣는 동안에는 onChange 를 무시한다(값을 비웠다 채우는 사이를 DB 변경으로 보지 않게) */
  const syncing = useRef(false);
  /** 상세 요청 순번(늦게 온 이전 일정의 응답을 버린다) */
  const detailSeq = useRef(0);

  const loadDetail = (jobUid: string | undefined) => {
    const seq = detailSeq.current += 1;
    setDetail(null);
    if (!jobUid) return;
    fetchJobDetail(jobUid).then((value) => {
      if (seq === detailSeq.current) setDetail(value);
    }).catch(() => undefined);
  };

  const fields = useMemo<FormFieldDef[]>(() => [
    ...(system ? [] : [{ name: 'jobName', label: t('이름'), required: true, rule: { maxLength: 200 } } as FormFieldDef]),
    CRON_FIELD,
    ...(showDb ? [{ name: 'vconnid', label: 'DB', renderType: 'dropdown', required: true, listItem: { list: databases.map((db) => ({ label: db.vname, value: db.vconnid })) } } as FormFieldDef] : []),
    ...dataFields,
    { name: 'jobDescription', label: t('설명'), renderType: 'textarea' },
  ], [showDb, databases, dataFields, system]);
  const dataNames = dataFields.map((field) => field.name!);

  const formValues = (target: Job, targetData: D) => ({
    jobName: target.jobName,
    cronExpression: target.cronExpression,
    vconnid: target.vconnid,
    jobDescription: target.jobDescription ?? '',
    ...Object.fromEntries(dataNames.map((name) => [name, (targetData as Record<string, unknown>)[name] ?? ''])),
  });

  const setData = (patch: Partial<D>) => {
    setDataState((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(patch).map((key) => [key, undefined])) }));
  };

  const fill = (target: Job, targetData: D) => {
    setJob(target);
    setDataState(targetData);
    setErrors({});
    vconnidRef.current = target.vconnid;
    syncing.current = true;
    try {
      formRef.current?.setValues(formValues(target, targetData));
    } finally {
      syncing.current = false;
    }
  };

  const open = (item: Job) => {
    // DB 가 없는 일정(Task Job)은 목록에 vconnid 가 비어 온다. 저장할 때는 새로 만들 때와 같은 값이 있어야 한다
    fill({ ...item, vconnid: item.vconnid || empty().vconnid, jobDescription: item.jobDescription ?? '' }, parse(item.jobData));
    loadDetail(item.jobUid);
  };

  const reset = () => {
    fill(empty(), emptyData());
    loadDetail(undefined);
    setTab('form');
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
        // 화면에 그 항목의 오류 자리가 없을 수 있어(jobData, jobUid 등) 알림도 함께 띄운다
        setErrors({ [field]: message });
        toast.error(message);
      } else {
        toast.error(message);
      }
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    setTab('form');
    if (system && !job.jobUid) {
      toast.info(t('목록에서 일정을 고르세요.'));
      return;
    }
    const values = formRef.current?.validate<Record<string, unknown>>();
    if (!values) return;
    const nextJob: Job = {
      ...job,
      jobName: system ? job.jobName : String(values.jobName ?? ''),
      cronExpression: String(values.cronExpression ?? '').trim(),
      vconnid: showDb ? String(values.vconnid ?? '') : job.vconnid,
      jobDescription: String(values.jobDescription ?? ''),
    };
    const nextData = { ...data, ...Object.fromEntries(dataNames.map((name) => [name, values[name]])) } as D;
    const found = validate(nextJob, nextData);
    const first = Object.keys(found).find((key) => found[key]);
    if (first) {
      setErrors(found);
      document.getElementById(`job-${first}`)?.focus();
      return;
    }
    void run(async () => {
      if (!await confirmDialog({ title: t('일정 저장'), message: t('\'{0}\' 을 저장할까요?', nextJob.jobName), confirmLabel: t('저장') })) return;
      await saveJob(kind, { ...nextJob, jobData: serialize(nextData) });
      toast.success(t('저장했습니다.'));
      gridRef.current?.reload();
      if (nextJob.jobUid) {
        setJob(nextJob);
        setDataState(nextData);
        // 주기를 바꾸면 트리거의 다음 실행 시각이 바뀐다
        loadDetail(nextJob.jobUid);
      } else {
        reset();
      }
    });
  };

  /** 고른 일정이 있어야 하는 작업 */
  const withJob = (action: (jobUid: string) => Promise<void>) => () => {
    if (!job.jobUid) {
      toast.info(t('목록에서 일정을 고르세요.'));
      return;
    }
    void run(() => action(job.jobUid!));
  };

  const remove = withJob(async (jobUid) => {
    if (!await confirmDialog({ title: t('일정 삭제'), message: t('\'{0}\' 을 삭제할까요?', job.jobName), confirmLabel: t('삭제'), destructive: true })) return;
    await deleteJob(jobUid);
    toast.success(t('삭제했습니다.'));
    gridRef.current?.reload();
    reset();
  });

  const control = (mode: JobControl) => withJob(async (jobUid) => {
    const label = { RUN: t('지금 실행'), PAUSE: t('멈춤'), RESUME: t('다시 시작') }[mode];
    if (!await confirmDialog({ title: t('일정 {0}', label), message: t('\'{0}\' 을 {1}할까요?', job.jobName, label), confirmLabel: label })) return;
    await controlJob(jobUid, mode);
    toast.success(t('{0} 요청을 보냈습니다.', label));
    loadDetail(jobUid);
  });

  const gridFields = useMemo<GridFieldOption[]>(() => [
    { name: 'jobName', label: t('이름'), width: 160 },
    ...(showDb ? [{ name: 'vnameText', label: 'DB', width: 110 }] : []),
    { name: 'cronExpression', label: t('주기'), width: 120 },
  ], [showDb]);

  const load = async (query: PageQuery) => {
    const result = await fetchJobs(kind, query);
    return { ...result, list: result.list.map((item) => ({ ...item, vnameText: item.deleteVconnid ? t('삭제된 DB') : item.vname })) };
  };

  const buttons: GridButton[] = [
    { name: 'run', label: t('지금 실행'), icon: 'start', onClick: control('RUN') },
    { name: 'pause', label: t('멈춤'), icon: 'pause', onClick: control('PAUSE') },
    { name: 'resume', label: t('다시 시작'), icon: 'restart', onClick: control('RESUME') },
  ];

  const triggers = (detail?.triggerList ?? []).map((trigger) => ({
    ...trigger,
    // 지금 실행 트리거는 주기 트리거와 이름(jobUid)이 같다. 행 id 는 그룹까지 붙인다
    rowKey: `${trigger.triggerGroup ?? ''}/${trigger.triggerName}`,
    nextText: trigger.nextFireTime > 0 ? formatDateTime(trigger.nextFireTime) : '-',
    prevText: trigger.prevFireTime > 0 ? formatDateTime(trigger.prevFireTime) : '-',
  }));

  return (
    <section>
      <PageHeader title={title} description={description} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ListGrid<Job>
          ref={gridRef}
          label={t('일정 목록')}
          fields={gridFields}
          load={load}
          deps={[kind]}
          searchPlaceholder={t('이름')}
          buttons={buttons}
          pageSize={ADMIN_PAGE_SIZE}
          rowHeight={ADMIN_ROW_HEIGHT}
          height={adminGridHeight()}
          rowIdField="jobUid"
          onRowClick={open}
          rowClickFields={['jobName']}
        />
        <section aria-label={t('일정 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto truncate text-base font-semibold">{job.jobUid ? job.jobName : system ? t('목록에서 일정을 고르세요.') : t('새 일정')}</h2>
            {!system && <Button size="sm" variant="outline" onClick={reset} disabled={busy}>{t('새로 만들기')}</Button>}
            {job.jobUid && !system && <Button size="sm" variant="outline" className="text-destructive" onClick={remove} disabled={busy}>{t('삭제')}</Button>}
            <Button size="sm" onClick={save} disabled={busy}>{t('저장')}</Button>
          </div>
          <div role="tablist" aria-label={t('일정 보기')} className="flex gap-1 border-b">
            <Button role="tab" aria-selected={tab === 'form'} variant="ghost" size="sm" className={tab === 'form' ? 'border-b-2 border-primary' : ''} onClick={() => setTab('form')}>{t('설정')}</Button>
            <Button role="tab" aria-selected={tab === 'history'} variant="ghost" size="sm" disabled={!job.jobUid} className={tab === 'history' ? 'border-b-2 border-primary' : ''} onClick={() => setTab('history')}>
              <History />
              {t('실행 이력')}
            </Button>
          </div>
          {tab === 'history' && job.jobUid && <HistoryTable load={(query) => fetchJobHistory(job.jobUid!, query)} deps={[job.jobUid]} downloadable={kind !== 'task-jobs' && kind !== 'system-jobs'} />}
          {/* 이력을 보는 동안에도 입력 값을 지키려고 폼은 숨기기만 한다 */}
          {/* "주기 설정" 버튼(cron 필드 안)은 위임 click 으로 받는다 */}
          <div
            className={tab === 'history' && job.jobUid ? 'hidden' : 'flex flex-col gap-3'}
            onClick={(event) => {
              if ((event.target as HTMLElement).closest('[data-cron-open]')) setCronOpen(true);
            }}
          >
            <DaraFormView
              ref={formRef}
              fields={fields}
              initialValues={formValues(job, data)}
              onSubmit={save}
              onChange={(values) => {
                // DB 를 바꾸면 스키마 / 객체 유형을 다시 불러오도록 알려 준다
                const vconnid = String(values.vconnid ?? '');
                if (syncing.current || !showDb || vconnid === vconnidRef.current) return;
                vconnidRef.current = vconnid;
                setJob((prev) => ({ ...prev, vconnid }));
                if (resetOnDbChange) setData(resetOnDbChange());
              }}
              aria-label={t('일정 설정')}
            />
            {renderForm(job, data, setData, errors)}
            <CronBuilderDialog
              open={cronOpen}
              value={cronOpen ? String(formRef.current?.values().cronExpression ?? '') : ''}
              onApply={(expression) => {
                formRef.current?.setValues({ cronExpression: expression }, false);
                setCronOpen(false);
                formRef.current?.focus('cronExpression');
              }}
              onClose={() => setCronOpen(false)}
            />
            {job.jobUid && (
              <section aria-label={t('트리거 정보')} className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">{t('트리거')}</h3>
                {triggers.length === 0
                  ? <p className="text-xs text-muted-foreground">{t('등록된 트리거가 없습니다. 스케줄러(Quartz)가 꺼져 있으면 비어 있습니다.')}</p>
                  : <ListGrid label={t('트리거')} fields={TRIGGER_FIELDS} items={triggers} rowIdField="rowKey" rowHeight={ADMIN_ROW_HEIGHT} height={130} />}
              </section>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}

const DATA_BACKUP_FIELDS: FormFieldDef[] = [
  { name: 'charset', label: t('문자셋') },
  { name: 'exportType', label: t('파일 형식'), renderType: 'dropdown', listItem: { list: DATA_EXPORT_TYPES.map((type) => ({ label: type.label, value: type.value })) } },
];
const DDL_BACKUP_FIELDS: FormFieldDef[] = [{ name: 'charset', label: t('문자셋') }];

/** 데이터 백업(기존 scheduler/dataBackupMgmt.jsp) */
export function DataBackupPage() {
  const { databases } = useDatabaseOptions();
  return (
    <JobShell<DataBackupData>
      kind="data-backups"
      title={t('데이터 백업')}
      description={t('일정에 맞춰 테이블 데이터를 파일로 내보냅니다.')}
      databases={databases}
      parse={parseDataBackup}
      emptyData={() => parseDataBackup(null)}
      dataFields={DATA_BACKUP_FIELDS}
      resetOnDbChange={() => ({ schema: '', exportItems: [] })}
      serialize={(data) => JSON.stringify(data.isAllData ? { ...data, exportItems: [] } : data)}
      validate={(_, data) => ({
        schema: data.schema ? undefined : t('스키마를 고르세요.'),
        exportItems: data.isAllData || data.exportItems.length > 0 ? undefined : t('백업할 테이블을 추가하세요.'),
      })}
      renderForm={(job, data, setData, errors) => <DataBackupFields vconnid={job.vconnid} data={data} setData={setData} errors={errors} />}
    />
  );
}

function DataBackupFields({ vconnid, data, setData, errors }: { vconnid: string; data: DataBackupData; setData: (patch: Partial<DataBackupData>) => void; errors: Errors }) {
  const [schemas, setSchemas] = useState<string[]>([]);
  const [tables, setTables] = useState<string[]>([]);

  useEffect(() => {
    if (!vconnid) {
      setSchemas([]);
      return;
    }
    fetchBackupSchemas(vconnid).then(setSchemas).catch(() => setSchemas([]));
  }, [vconnid]);

  useEffect(() => {
    if (!vconnid || !data.schema) {
      setTables([]);
      return;
    }
    fetchBackupTables(vconnid, data.schema).then((list) => setTables(list.map((item) => item.name))).catch(() => setTables([]));
  }, [vconnid, data.schema]);

  const selected = data.exportItems.map((item) => item.name);
  return (
    <>
      <SelectField id="job-schema" label={t('스키마')} required value={data.schema} onChange={(value) => setData({ schema: value, exportItems: [] })} error={errors.schema} disabled={!vconnid}>
        <option value="">{t('선택')}</option>
        {[...(data.schema && !schemas.includes(data.schema) ? [data.schema] : []), ...schemas].map((schema) => <option key={schema} value={schema}>{schema}</option>)}
      </SelectField>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={data.isAllData} onChange={(e) => setData({ isAllData: e.target.checked })} />
        {t('모든 테이블')}
      </label>
      {!data.isAllData && (
        <div id="job-exportItems" tabIndex={-1} className="flex flex-col gap-1">
          <TransferList
            sourceLabel={t('고를 수 있는 항목')}
            targetLabel={t('백업할 테이블')}
            source={tables.filter((name) => !selected.includes(name)).map((name) => ({ id: name, label: name }))}
            target={selected.map((name) => ({ id: name, label: name }))}
            onAdd={async (ids) => setData({ exportItems: [...data.exportItems, ...ids.map((name) => ({ name }))] })}
            onRemove={async (ids) => setData({ exportItems: data.exportItems.filter((item) => !ids.includes(item.name)) })}
            onReorder={(ids) => setData({ exportItems: ids.map((name) => data.exportItems.find((item) => item.name === name) ?? { name }) })}
          />
          {errors.exportItems && <p role="alert" className="text-xs text-destructive">{errors.exportItems}</p>}
        </div>
      )}
    </>
  );
}

/** DDL 백업(기존 scheduler/ddlBackupMgmt.jsp) */
export function DdlBackupPage() {
  const { databases } = useDatabaseOptions();
  return (
    <JobShell<DdlBackupData>
      kind="ddl-backups"
      title={t('DDL 백업')}
      description={t('일정에 맞춰 테이블, 뷰 같은 객체의 DDL 을 파일로 내보냅니다.')}
      databases={databases}
      parse={parseDdlBackup}
      emptyData={() => parseDdlBackup(null)}
      dataFields={DDL_BACKUP_FIELDS}
      serialize={(data) => JSON.stringify(data)}
      validate={(_, data) => ({ exportItems: data.exportItems.length > 0 ? undefined : t('백업할 객체 유형을 추가하세요.') })}
      renderForm={(job, data, setData, errors) => <DdlBackupFields vconnid={job.vconnid} data={data} setData={setData} errors={errors} />}
    />
  );
}

function DdlBackupFields({ vconnid, data, setData, errors }: { vconnid: string; data: DdlBackupData; setData: (patch: Partial<DdlBackupData>) => void; errors: Errors }) {
  const [types, setTypes] = useState<ObjectTypeInfo[]>([]);
  useEffect(() => {
    if (!vconnid) {
      setTypes([]);
      return;
    }
    fetchObjectTypes('ddl-backups', vconnid).then((result) => setTypes(result.list)).catch(() => setTypes([]));
  }, [vconnid]);

  const selected = data.exportItems.map((item) => item.contentid);
  return (
    <>
      <div id="job-exportItems" tabIndex={-1} className="flex flex-col gap-1">
        <TransferList
          sourceLabel={t('고를 수 있는 항목')}
          targetLabel={t('백업할 객체 유형')}
          source={types.filter((type) => !selected.includes(type.contentid)).map((type) => ({ id: type.contentid, label: type.name }))}
          target={data.exportItems.map((item) => ({ id: item.contentid, label: item.name }))}
          onAdd={async (ids) => setData({ exportItems: [...data.exportItems, ...types.filter((type) => ids.includes(type.contentid)).map((type) => ({ name: type.name, contentid: type.contentid }))] })}
          onRemove={async (ids) => setData({ exportItems: data.exportItems.filter((item) => !ids.includes(item.contentid)) })}
          onReorder={(ids) => setData({ exportItems: ids.map((id) => data.exportItems.find((item) => item.contentid === id)).filter((item): item is (typeof data.exportItems)[number] => Boolean(item)) })}
        />
        {errors.exportItems && <p role="alert" className="text-xs text-destructive">{errors.exportItems}</p>}
      </div>
    </>
  );
}

/** System Job: 시스템이 등록하는 일정(백업 파일 정리 등)의 주기를 고친다. 관리자만 쓴다 */
export function SystemJobPage() {
  return (
    <JobShell<Record<string, never>>
      kind="system-jobs"
      title="System Job"
      description={t('시스템이 등록한 일정의 실행 주기를 바꿉니다. 만들거나 지울 수 없습니다.')}
      databases={[]}
      showDb={false}
      system
      parse={() => ({})}
      emptyData={() => ({})}
      serialize={() => '{}'}
      validate={() => ({})}
      renderForm={() => null}
    />
  );
}

/** Task Job(기존 scheduler/taskJobMgmt.jsp): 여러 Task 를 순서대로 실행 */
export function TaskJobPage() {
  const [tasks, setTasks] = useState<TaskBase[]>([]);
  useEffect(() => {
    fetchJobTasks().then(setTasks).catch(() => setTasks([]));
  }, []);
  return (
    <JobShell<TaskJobData>
      kind="task-jobs"
      title="Task Job"
      description={t('SQL Task, 데이터 Mig Task 를 골라 일정에 맞춰 순서대로 실행합니다.')}
      databases={[]}
      showDb={false}
      parse={parseTaskJob}
      emptyData={() => parseTaskJob(null)}
      serialize={(data) => JSON.stringify(data)}
      validate={(_, data) => ({ mappedTaskList: data.mappedTaskList.length > 0 ? undefined : t('Task 를 추가하세요.') })}
      renderForm={(_, data, setData, errors) => {
        const selected = data.mappedTaskList.map((item) => item.taskId);
        return (
          <>
            <div role="radiogroup" aria-label={t('오류가 나도 계속')} className="flex items-center gap-4 text-sm">
              <span className="font-medium">{t('오류가 나도 계속')}</span>
              {[true, false].map((value) => (
                <label key={String(value)} className="flex items-center gap-1.5">
                  <input type="radio" name="continueOnError" checked={data.continueOnError === value} onChange={() => setData({ continueOnError: value })} />
                  {value ? 'Y' : 'N'}
                </label>
              ))}
            </div>
            <div id="job-mappedTaskList" tabIndex={-1} className="flex flex-col gap-1">
              <TransferList
                sourceLabel={t('고를 수 있는 항목')}
                targetLabel={t('실행할 Task(순서대로)')}
                source={tasks.filter((task) => !selected.includes(task.taskId!)).map((task) => ({ id: task.taskId!, label: `${task.taskName} (${task.taskType ?? ''})` }))}
                target={data.mappedTaskList.map((item) => ({ id: item.taskId, label: item.taskName }))}
                onAdd={async (ids) => setData({ mappedTaskList: [...data.mappedTaskList, ...tasks.filter((task) => ids.includes(task.taskId!)).map((task) => ({ taskId: task.taskId!, taskName: task.taskName }))] })}
                onRemove={async (ids) => setData({ mappedTaskList: data.mappedTaskList.filter((item) => !ids.includes(item.taskId)) })}
                onReorder={(ids) => setData({ mappedTaskList: ids.map((id) => data.mappedTaskList.find((item) => item.taskId === id)).filter((item): item is (typeof data.mappedTaskList)[number] => Boolean(item)) })}
              />
              {errors.mappedTaskList && <p role="alert" className="text-xs text-destructive">{errors.mappedTaskList}</p>}
            </div>
          </>
        );
      }}
    />
  );
}
