import type { DatabaseForm, DatabaseItem, JdbcProvider } from '../apis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import type { GridButton, ListGridHandle } from '@/common/components/grid/ListGrid';
import type { PageQuery } from '@/common/hooks/usePagedList';
import { Plug } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { statusCell } from '@/common/components/grid/status';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Input } from '@/common/components/ui/input';
import { Label } from '@/common/components/ui/label';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { invalidField } from '@/http/api-result';
import {
  checkDatabaseConnection,
  closeDatabasePool,
  copyDatabase,
  deleteDatabase,
  fetchDatabase,
  fetchDatabases,
  fetchJdbcProviders,
  fetchJdbcUrlFormats,
  newDatabaseForm,
  resetDatabasePool,
  saveDatabase,
  viewDatabasePassword,
} from '../apis';

type Errors = Partial<Record<keyof DatabaseForm, string>>;

/** 옵션 탭에 있는 필드(검사 오류가 나면 그 탭으로 옮긴다) */
const OPTION_FIELDS: (keyof DatabaseForm)[] = ['useYn', 'enableConnectionPool', 'lazyloadYn', 'basetableYn', 'schemaViewYn', 'useColumnLabel', 'testWhileIdle', 'minIdle', 'maxActive', 'timeout', 'exportcount', 'maxSelectCount'];

const STATUS_LABEL: Record<string, string> = {
  STOP: t('중지'),
  SHUTDOWN: t('종료'),
};

/** 입력 검사(기존 v-validate 규칙: 이름 / 드라이버 필수, 길이, 숫자 범위, 비밀번호 확인) */
export function validateDatabase(form: DatabaseForm): Errors {
  const errors: Errors = {};
  if (!form.vname.trim()) errors.vname = t('이름을 입력하세요.');
  else if (form.vname.length > 250) errors.vname = t('250자 이하로 입력하세요.');
  if (!form.vdriver) errors.vdriver = t('JDBC 제공자를 선택하세요.');
  if (form.urlDirectYn === 'Y') {
    if (!form.vurl.trim()) errors.vurl = t('JDBC URL 을 입력하세요.');
  } else if (!form.vserverip.trim()) {
    errors.vserverip = t('서버 주소를 입력하세요.');
  }
  if (form.vport < -1 || form.vport > 65535) errors.vport = t('-1 ~ 65535 사이로 입력하세요.');
  if (!form.vconnid || form.passwordChange) {
    if (form.vpw !== form.confirmPw) errors.confirmPw = t('비밀번호가 같지 않습니다.');
  }
  const ranges: [keyof DatabaseForm, number, number][] = [['minIdle', -1, 1000], ['maxActive', -1, 1000], ['timeout', -1, 1000000], ['exportcount', -1, 100000000], ['maxSelectCount', -1, 100000000]];
  ranges.forEach(([key, min, max]) => {
    const value = form[key] as number;
    if (!Number.isFinite(value) || value < min || value > max) errors[key] = t('{0} ~ {1} 사이로 입력하세요.', min, max);
  });
  return errors;
}

const YN_KEYS: (keyof DatabaseForm)[] = ['urlDirectYn', 'useYn', 'enableConnectionPool', 'lazyloadYn', 'basetableYn', 'schemaViewYn', 'useColumnLabel', 'testWhileIdle'];
const NUMBER_KEYS: (keyof DatabaseForm)[] = ['vport', 'minIdle', 'maxActive', 'timeout', 'exportcount', 'maxSelectCount'];

/** DatabaseForm → daracl form 값 */
function toValues(form: DatabaseForm): Record<string, unknown> {
  return { ...form, passwordChange: form.passwordChange ? 'Y' : 'N' };
}

/** daracl form 값 → DatabaseForm 일부(있는 필드만) */
function fromValues(values: Record<string, unknown>): Partial<DatabaseForm> {
  const patch: Record<string, unknown> = {};
  Object.entries(values).forEach(([key, value]) => {
    if (key === 'passwordChange') patch[key] = value === 'Y';
    else if (YN_KEYS.includes(key as keyof DatabaseForm)) patch[key] = value === 'Y' ? 'Y' : 'N';
    else if (NUMBER_KEYS.includes(key as keyof DatabaseForm)) patch[key] = value === '' || value === null || value === undefined ? Number.NaN : Number(value);
    else patch[key] = String(value ?? '');
  });
  return patch as Partial<DatabaseForm>;
}

function yn(name: string, label: string): FormFieldDef {
  return { name, label, renderType: 'checkbox', listItem: { list: [{ label: t('사용'), value: 'Y' }] } };
}

function numberField(name: string, label: string, min: number, max: number): FormFieldDef {
  return { name, label, renderType: 'number', rule: { min, max } };
}

const OPTION_FORM: FormFieldDef[] = [
  yn('useYn', t('사용')),
  yn('enableConnectionPool', t('연결 풀 사용')),
  yn('lazyloadYn', t('메타 정보 나중에 읽기(lazy load)')),
  yn('basetableYn', t('기본 테이블만 보기')),
  yn('schemaViewYn', t('스키마 보기')),
  yn('useColumnLabel', t('컬럼 label 사용')),
  yn('testWhileIdle', t('유휴 연결 검사(test while idle)')),
  numberField('minIdle', t('최소 유휴 연결'), -1, 1000),
  numberField('maxActive', t('최대 연결'), -1, 1000),
  numberField('timeout', t('연결 대기 시간(초)'), -1, 1000000),
  numberField('exportcount', t('내보내기 최대 건수'), -1, 100000000),
  numberField('maxSelectCount', t('조회 최대 건수'), -1, 100000000),
];

const GRID_FIELDS = [
  { name: 'vname', label: t('이름'), width: 120 },
  { name: 'vdbschema', label: t('스키마'), width: 70 },
  { name: 'statusText', label: t('상태'), width: 54, cellClassName: statusCell({ '사용 중': 'good', 중지: 'warning', 종료: 'critical' }) },
  { name: 'password', label: t('비밀번호'), width: 60, renderer: { type: 'button' } },
  { name: 'poolReset', label: t('풀 초기화'), width: 66, renderer: { type: 'button' } },
  { name: 'poolClose', label: t('풀 닫기'), width: 56, renderer: { type: 'button' } },
];

async function loadDatabases(query: PageQuery) {
  const result = await fetchDatabases(query);
  return {
    ...result,
    list: result.list.map((item) => ({ ...item, statusText: STATUS_LABEL[item.status] ?? t('사용 중'), password: t('보기'), poolReset: t('초기화'), poolClose: t('닫기') })),
  };
}

/** DB 연결 관리(기존 admin/databaseMgmt.jsp) */
export default function DatabasesPage() {
  const gridRef = useRef<ListGridHandle>(null);
  const basicRef = useRef<DaraFormHandle>(null);
  const optionRef = useRef<DaraFormHandle>(null);
  const [providers, setProviders] = useState<JdbcProvider[]>([]);
  const [urlFormats, setUrlFormats] = useState<Record<string, string>>({});
  const [form, setForm] = useState<DatabaseForm>(newDatabaseForm);
  const [tab, setTab] = useState<'basic' | 'option'>('basic');
  const [busy, setBusy] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState<DatabaseItem | null>(null);
  // 코드로 값을 넣는 동안에는 onChange 를 무시한다(이전 상태로 계산하지 않게)
  const syncing = useRef(false);

  useEffect(() => {
    fetchJdbcProviders().then(setProviders).catch(() => setProviders([]));
    fetchJdbcUrlFormats().then(setUrlFormats).catch(() => setUrlFormats({}));
  }, []);

  const provider = useMemo(() => providers.find((item) => item.driverProviderId === form.vdriver), [providers, form.vdriver]);
  const needPassword = !form.vconnid || form.passwordChange;

  // URL 직접 입력 / 비밀번호 바꾸기에 따라 필드가 바뀐다(바뀌면 폼을 다시 만들고 값은 유지)
  const basicFields = useMemo<FormFieldDef[]>(() => {
    const versions = provider?.versionList ?? [];
    const versionOptions = [
      ...(form.vdbversion && !versions.some((item) => item.version === form.vdbversion) ? [{ label: form.vdbversion, value: form.vdbversion }] : []),
      ...versions.map((item) => ({ label: item.version, value: item.version })),
    ];
    return [
      { name: 'vname', label: t('이름'), required: true, rule: { maxLength: 250 } },
      {
        name: 'vdriver',
        label: t('JDBC 제공자'),
        renderType: 'dropdown',
        required: true,
        description: providers.length === 0 ? t('JDBC 제공자 관리에서 먼저 등록하세요.') : undefined,
        listItem: { list: providers.map((item) => ({ label: item.providerName, value: item.driverProviderId })) },
      },
      { name: 'vdbversion', label: t('DB 버전'), renderType: 'dropdown', listItem: { list: versionOptions } },
      { name: 'urlDirectYn', label: 'JDBC URL', renderType: 'checkbox', description: t('끄면 서버 주소 / 포트 / DB 이름으로 URL 을 만든다'), listItem: { list: [{ label: t('직접 입력'), value: 'Y' }] } },
      ...(form.urlDirectYn === 'Y'
        ? [{ name: 'vurl', label: 'JDBC URL', required: true, rule: { maxLength: 250 } }]
        : [
            { name: 'vserverip', label: t('서버 주소'), required: true, rule: { maxLength: 45 } },
            numberField('vport', t('포트'), -1, 65535),
            { name: 'vdatabasename', label: t('DB 이름'), rule: { maxLength: 250 } },
          ]),
      { name: 'vid', label: t('DB 사용자'), rule: { maxLength: 100 } },
      { name: 'vdbschema', label: t('기본 스키마') },
      ...(form.vconnid ? [{ name: 'passwordChange', label: t('비밀번호'), renderType: 'checkbox', listItem: { list: [{ label: t('바꾸기'), value: 'Y' }] } }] : []),
      ...(needPassword
        ? [
            { name: 'vpw', label: t('DB 비밀번호'), renderType: 'password', rule: { maxLength: 500 } },
            { name: 'confirmPw', label: t('비밀번호 확인'), renderType: 'password', rule: { maxLength: 500 } },
          ]
        : []),
    ] as FormFieldDef[];
  }, [providers, provider, form.vdbversion, form.urlDirectYn, form.vconnid, needPassword]);

  const setFormValues = (next: DatabaseForm) => {
    syncing.current = true;
    try {
      basicRef.current?.setValues(toValues(next));
      optionRef.current?.setValues(toValues(next));
    } finally {
      syncing.current = false;
    }
  };

  const fill = (next: DatabaseForm) => {
    setForm(next);
    setFormValues(next);
  };

  /** 폼 값이 바뀌면 상태에 반영. 제공자를 바꾸면 DB 버전 기본값과 (새 연결이면) URL 예시를 채운다(기존 setProviderInfo) */
  const changeValues = (values: Record<string, unknown>) => {
    if (syncing.current) return;
    const patch = fromValues(values);
    if (patch.vdriver !== undefined && patch.vdriver !== form.vdriver) {
      const next = providers.find((item) => item.driverProviderId === patch.vdriver);
      const versions = next?.versionList ?? [];
      const vdbversion = form.vdbversion || (versions.length > 0 ? versions[versions.length - 1].version : '');
      const vurl = !form.vconnid && next && next.dbType !== provider?.dbType ? (urlFormats[next.driverId ?? ''] ?? '').trim() : form.vurl;
      const merged = { ...form, ...patch, vdbversion, vurl };
      setForm(merged);
      syncing.current = true;
      try {
        basicRef.current?.setValues({ vdbversion, vurl }, false);
      } finally {
        syncing.current = false;
      }
      return;
    }
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const newItem = () => {
    fill(newDatabaseForm());
    setTab('basic');
  };

  const open = async (item: DatabaseItem) => {
    if (form.vconnid === item.vconnid) return;
    try {
      fill(await fetchDatabase(item.vconnid));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  /** 오류 필드가 있는 탭으로 옮기고 초점 */
  const focusField = (field: string, message?: string) => {
    const option = OPTION_FIELDS.includes(field as keyof DatabaseForm);
    setTab(option ? 'option' : 'basic');
    requestAnimationFrame(() => (option ? optionRef : basicRef).current?.focus(field));
    if (message) toast.error(message);
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      const field = invalidField(e);
      if (field) focusField(field, (e as Error).message || t('입력 값을 확인하세요.'));
      else toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /** 두 폼(daracl form) 검사 + 비밀번호 확인 / 숫자 범위 검사. 통과하면 저장할 값 */
  const validate = (): DatabaseForm | null => {
    const basic = basicRef.current?.validate<Record<string, unknown>>();
    if (!basic) {
      setTab('basic');
      return null;
    }
    const option = optionRef.current?.validate<Record<string, unknown>>();
    if (!option) {
      setTab('option');
      return null;
    }
    const merged = { ...form, ...fromValues(basic), ...fromValues(option) };
    const found = validateDatabase(merged);
    const first = Object.keys(found)[0];
    if (first) {
      focusField(first, found[first as keyof DatabaseForm]);
      return null;
    }
    return merged;
  };

  const save = () => {
    const merged = validate();
    if (!merged) return;
    void run(async () => {
      if (merged.vconnid && merged.passwordChange && !await confirmDialog({ title: t('비밀번호 변경'), message: t('DB 비밀번호를 바꿀까요?'), confirmLabel: t('바꾸기') })) return;
      await saveDatabase(merged);
      // 기존 화면과 같이 저장 후 새 입력 상태로
      toast.success(t('저장했습니다. 연결 정보를 바꿨다면 연결 풀을 초기화하세요.'));
      gridRef.current?.reload();
      newItem();
    });
  };

  const check = () => {
    const merged = validate();
    if (!merged) return;
    void run(async () => {
      await checkDatabaseConnection(merged);
      toast.success(t('연결에 성공했습니다.'));
    });
  };

  /** 고른 연결이 있어야 하는 작업 */
  const withCurrent = (action: (vconnid: string) => Promise<void>) => () => {
    if (!form.vconnid) {
      toast.info(t('목록에서 DB 를 고르세요.'));
      return;
    }
    void run(() => action(form.vconnid!));
  };

  const copy = withCurrent(async (vconnid) => {
    if (!await confirmDialog({ title: t('연결 복사'), message: t('\'{0}\' 연결 정보를 복사할까요?', form.vname), confirmLabel: t('복사') })) return;
    const copied = await copyDatabase(vconnid);
    toast.success(t('복사했습니다.'));
    gridRef.current?.reload();
    fill(await fetchDatabase(copied));
  });

  const remove = withCurrent(async (vconnid) => {
    if (!await confirmDialog({ title: t('연결 삭제'), message: t('\'{0}\' 연결을 삭제할까요?\n이 DB 의 권한 / 매니저 지정도 함께 사라집니다.', form.vname), confirmLabel: t('삭제'), destructive: true })) return;
    await deleteDatabase(vconnid);
    toast.success(t('삭제했습니다.'));
    gridRef.current?.reload();
    newItem();
  });

  const poolReset = (item: DatabaseItem) => void run(async () => {
    if (!await confirmDialog({ title: t('연결 풀 초기화'), message: t('\'{0}\' 연결 풀을 초기화할까요?\n사용 중인 연결이 끊깁니다.', item.vname), confirmLabel: t('초기화') })) return;
    await resetDatabasePool(item.vconnid);
    toast.success(t('연결 풀을 초기화했습니다.'));
    gridRef.current?.reload();
  });

  const poolClose = (item: DatabaseItem) => void run(async () => {
    if (!await confirmDialog({ title: t('연결 풀 닫기'), message: t('\'{0}\' 연결 풀을 닫을까요?\n사용자가 다시 접속하면 새로 만들어집니다.', item.vname), confirmLabel: t('닫기'), destructive: true })) return;
    await closeDatabasePool(item.vconnid);
    toast.success(t('연결 풀을 닫았습니다.'));
    gridRef.current?.reload();
  });

  const buttons: GridButton[] = [
    { name: 'new', label: t('새로 만들기'), icon: 'add', onClick: newItem },
    { name: 'copy', label: t('복사'), icon: 'copy', onClick: copy },
    { name: 'delete', label: t('삭제'), icon: 'delete', onClick: remove },
  ];

  return (
    <section>
      <PageHeader title={t('Database 관리')} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ListGrid<DatabaseItem>
          ref={gridRef}
          label={t('DB 목록')}
          fields={GRID_FIELDS}
          load={loadDatabases}
          searchPlaceholder={t('DB 이름')}
          buttons={buttons}
          rowIdField="vconnid"
          height={560}
          onRowClick={(item) => void open(item)}
          rowClickFields={['vname']}
          onCellButton={(name, item) => {
            if (name === 'password') setPasswordTarget(item);
            else if (name === 'poolReset') poolReset(item);
            else if (name === 'poolClose') poolClose(item);
          }}
        />

        <section aria-label={t('DB 연결 정보')} className="flex min-w-0 flex-col gap-3 rounded-md border p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <h2 className="mr-auto text-base font-semibold">{form.vconnid ? form.vname || t('DB 정보') : t('새 DB 연결')}</h2>
            <Button size="sm" variant="outline" onClick={check} disabled={busy}>
              <Plug />
              {t('연결 확인')}
            </Button>
            <Button size="sm" onClick={save} disabled={busy}>{t('저장')}</Button>
          </div>
          <div role="tablist" aria-label={t('정보 구분')} className="flex gap-1 border-b">
            {([['basic', t('기본 정보')], ['option', t('옵션')]] as const).map(([key, label]) => (
              <button
                key={key}
                id={`db-tab-${key}`}
                type="button"
                role="tab"
                aria-selected={tab === key}
                aria-controls={`db-panel-${key}`}
                className={cn('-mb-px border-b-2 px-3 py-1.5 text-sm', tab === key ? 'border-primary font-medium' : 'border-transparent text-muted-foreground')}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div id="db-panel-basic" role="tabpanel" aria-labelledby="db-tab-basic" hidden={tab !== 'basic'}>
            <DaraFormView ref={basicRef} fields={basicFields} initialValues={toValues(form)} onSubmit={save} onChange={changeValues} aria-label={t('기본 정보')} />
          </div>
          <div id="db-panel-option" role="tabpanel" aria-labelledby="db-tab-option" hidden={tab !== 'option'}>
            <DaraFormView ref={optionRef} fields={OPTION_FORM} initialValues={toValues(form)} onSubmit={save} onChange={changeValues} aria-label={t('옵션')} />
          </div>
        </section>
      </div>
      <PasswordViewDialog target={passwordTarget} onClose={() => setPasswordTarget(null)} />
    </section>
  );
}

/** DB 비밀번호 보기(로그인 비밀번호 확인 후) */
function PasswordViewDialog({ target, onClose }: { target: DatabaseItem | null; onClose: () => void }) {
  const [userPw, setUserPw] = useState('');
  const [dbPw, setDbPw] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setUserPw('');
    setDbPw(null);
    setError('');
  }, [target]);

  const submit = async () => {
    if (!target) return;
    if (!userPw.trim()) {
      setError(t('로그인 비밀번호를 입력하세요.'));
      return;
    }
    try {
      setDbPw(await viewDatabasePassword(target.vconnid, userPw));
      setError('');
    } catch {
      setError(t('비밀번호가 맞지 않습니다.'));
    }
  };

  return (
    <Dialog
      open={!!target}
      title={t('{0} 비밀번호 보기', target?.vname ?? '')}
      onClose={onClose}
      initialFocusId="db-pw-user"
      footer={(
        <>
          <Button variant="outline" onClick={onClose}>{t('닫기')}</Button>
          <Button onClick={() => void submit()}>{t('보기')}</Button>
        </>
      )}
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="db-pw-user">{t('로그인 비밀번호')}</Label>
          <Input id="db-pw-user" type="password" autoComplete="current-password" value={userPw} onChange={(e) => setUserPw(e.target.value)} aria-invalid={!!error} aria-describedby={error ? 'db-pw-error' : undefined} />
          {error && <p id="db-pw-error" className="text-xs text-destructive">{error}</p>}
        </div>
        {dbPw !== null && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="db-pw-value">{t('DB 비밀번호')}</Label>
            <Input id="db-pw-value" readOnly value={dbPw} className="font-mono" />
          </div>
        )}
      </form>
    </Dialog>
  );
}
