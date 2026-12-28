import type { ComponentProps, FormEvent, ReactNode } from 'react';
import type { InstallProgress, InstallStage, RestartState, SetupConfig, SetupDbType } from './apis';
import { Check, Circle, Database, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { FormField } from '@/common/components/form/FormField';
import { LoadingView } from '@/common/components/StatusView';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Select } from '@/common/components/ui/select';
import { changeLanguage, getLang, LANGUAGES, t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { differentFromId, email, firstError, hasErrors, identical, lengthBetween, minLength, numberAndChar, required } from '@/common/utils/validate';
import { AuthLayout, FormAlert } from '@/layouts/AuthLayout';
import { checkRestart, fetchInstallProgress, fetchSetupInfo, install, uploadDriver } from './apis';

/** 기존 설치 화면(setup/setup.jsp)의 문자셋 목록 */
export const CHARSETS = [
  'Cp874',
  'EUC-CN',
  'EUC-JP',
  'EUC-KR',
  'EUC-TW',
  'GB2312',
  'GB18030',
  'GBK',
  'ISO-8859-1',
  'ISO-8859-2',
  'ISO-8859-3',
  'ISO-8859-4',
  'ISO-8859-5',
  'ISO-8859-6',
  'ISO-8859-7',
  'ISO-8859-8',
  'ISO-8859-9',
  'ISO-8859-13',
  'ISO-8859-15',
  'KSC5601',
  'MS874',
  'MS932',
  'MS936',
  'MS949',
  'MS950',
  'MS950-HKSCS',
  'US-ASCII',
  'UTF-8',
  'UTF-16',
  'UTF-16BE',
  'UTF-16LE',
];

/** 서버가 목록을 주지 않을 때 쓰는 기본 메타 DB 종류 */
const DEFAULT_DB_TYPE: SetupDbType = { type: 'h2', label: 'H2', embedded: true, urlExample: null, driverClass: 'org.h2.Driver', driverAvailable: true };

/** 설치 진행 상태를 읽는 간격(ms) */
const PROGRESS_INTERVAL = 1000;

/** 마지막 입력 단계(확인) 번호. 0: 시작, 1~5: 단계, 6: 완료 */
const LAST_STEP = 5;
const DONE_STEP = 6;

interface StepInfo {
  label: string;
  description: string;
}

/** 단계 이름과 설명. 화면 언어가 정해진 뒤에 읽도록 함수로 둔다 */
function stepInfos(): StepInfo[] {
  return [
    { label: t('관리자 계정'), description: t('처음 로그인할 관리자 계정을 만듭니다.') },
    { label: t('사이트 설정'), description: t('파일 저장 경로, 기본 문자셋, 메타 DB 를 정합니다.') },
    { label: t('로그인 보안'), description: t('로그인할 때 추가 인증(OTP)을 쓸지 고릅니다.') },
    { label: t('예제 DB'), description: t('SQL 을 바로 써 볼 수 있는 예제 DB 를 만들지 고릅니다.') },
    { label: t('설치'), description: t('입력한 내용을 확인하고 설치합니다.') },
  ];
}

type Account = SetupConfig['userInfo'];
type AccountErrors = Partial<Record<keyof Account, string>>;
type YesNo = 'Y' | 'N';

/** 관리자 계정 검사(기존 설치 화면 규칙: 비밀번호 3자 이상, 숫자+문자, 아이디와 다름) */
export function validateAccount(account: Account): AccountErrors {
  return {
    id: firstError(required(account.id), lengthBetween(account.id, 2, 250)),
    name: required(account.name),
    email: firstError(required(account.email), email(account.email)),
    pw: firstError(required(account.pw), minLength(account.pw, 3), numberAndChar(account.pw), differentFromId(account.pw, account.id)),
    confirmPw: firstError(required(account.confirmPw), identical(account.confirmPw, account.pw)),
  };
}

/** 비밀번호 규칙별 충족 여부(입력하는 동안 보여 준다) */
export function passwordRules(pw: string, id: string): { label: string; ok: boolean }[] {
  return [
    { label: t('3자 이상'), ok: pw.length >= 3 },
    { label: t('숫자와 문자를 함께'), ok: pw !== '' && !numberAndChar(pw) },
    { label: t('아이디와 다르게'), ok: pw !== '' && !differentFromId(pw, id) },
  ];
}

export interface DbInput { url: string; username: string; pw: string; confirmPw: string }
type DbErrors = Partial<Record<keyof DbInput | 'type', string>>;

/** 내장 DB(H2) 비밀번호 길이(AppSetupService.EMBEDDED_DB_PW_MIN / MAX) */
const EMBEDDED_DB_PW_MIN = 4;
const EMBEDDED_DB_PW_MAX = 100;

/** 메타 DB 접속 정보 검사. 내장 DB(H2)는 새로 정할 비밀번호만 받는다 */
export function validateDb(dbType: SetupDbType, input: DbInput): DbErrors {
  if (dbType.embedded) {
    return {
      pw: firstError(
        input.pw === '' ? required(input.pw) : undefined,
        input.pw.length < EMBEDDED_DB_PW_MIN || input.pw.length > EMBEDDED_DB_PW_MAX ? t('{0}~{1}자로 입력하세요.', EMBEDDED_DB_PW_MIN, EMBEDDED_DB_PW_MAX) : undefined,
        /\s/.test(input.pw) ? t('공백 없이 입력하세요.') : undefined,
      ),
      confirmPw: firstError(input.confirmPw === '' ? required(input.confirmPw) : undefined, identical(input.confirmPw, input.pw)),
    };
  }
  const url = input.url.trim();
  const prefix = `jdbc:${dbType.type}:`;
  return {
    type: dbType.driverAvailable ? undefined : t('서버에 JDBC 드라이버({0})가 없습니다. 드라이버 jar 를 올리세요.', dbType.driverClass),
    url: firstError(required(url), url.toLowerCase().startsWith(prefix) ? undefined : t('{0} 로 시작하는 주소를 입력하세요.', prefix)),
    username: required(input.username.trim()),
  };
}

/** JDBC 드라이버를 받는 곳. Maven Central 에 없는 것은 제조사 안내를 적는다 */
export function driverSource(type: string): string {
  switch (type) {
    case 'mysql': return t('Maven Central 의 {0}', 'com.mysql:mysql-connector-j');
    case 'mariadb': return t('Maven Central 의 {0}', 'org.mariadb.jdbc:mariadb-java-client');
    case 'postgresql': return t('Maven Central 의 {0}', 'org.postgresql:postgresql');
    case 'sqlserver': return t('Maven Central 의 {0}', 'com.microsoft.sqlserver:mssql-jdbc');
    case 'oracle': return t('Maven Central 의 {0}', 'com.oracle.database.jdbc:ojdbc11');
    case 'cubrid': return t('CUBRID 홈페이지(cubrid.org)의 JDBC 드라이버');
    default: return t('DB 제조사가 제공하는 JDBC 드라이버');
  }
}

/** 메타 DB 를 H2 밖의 것으로 고를 때 보여 주는 JDBC 드라이버 안내. 드라이버가 없으면 jar 를 올릴 수 있다 */
function DriverGuide({ dbType, onUploaded }: { dbType: SetupDbType; onUploaded: (dbTypes: SetupDbType[]) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState(false);

  if (dbType.driverAvailable) {
    return (
      <FormAlert type="success">
        {uploaded ? t('{0} JDBC 드라이버를 올렸습니다. 이어서 설치할 수 있습니다.', dbType.label) : t('{0} JDBC 드라이버가 서버에 있습니다.', dbType.label)}
      </FormAlert>
    );
  }

  const upload = async () => {
    if (files.length === 0) {
      setUploadError(t('올릴 jar 파일을 고르세요.'));
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      const dbTypes = await uploadDriver(dbType.type, files);
      setFiles([]);
      setUploaded(true);
      onUploaded(dbTypes);
    } catch (e) {
      setUploadError((e as Error).message || t('드라이버를 올리지 못했습니다.'));
    } finally {
      setUploading(false);
    }
  };

  // 목록이 들어가므로 FormAlert(p) 대신 같은 모양의 div 를 쓴다
  return (
    <div role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
      <p className="font-medium">{t('{0} JDBC 드라이버가 서버에 없습니다. 드라이버 jar 를 올린 뒤 설치하세요.', dbType.label)}</p>
      <ol className="mt-1 list-decimal pl-5">
        <li>{t('드라이버 jar 를 받습니다: {0}', driverSource(dbType.type))}</li>
        <li>{t('받은 jar 를 아래에서 골라 올립니다. 서버를 다시 시작하지 않고 이어서 설치할 수 있습니다. (드라이버 클래스: {0})', dbType.driverClass)}</li>
      </ol>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Input
          type="file"
          accept=".jar"
          multiple
          aria-label={t('JDBC 드라이버 jar 파일')}
          className="max-w-sm bg-background"
          disabled={uploading}
          onChange={(e) => {
            setFiles(Array.from(e.target.files ?? []));
            setUploadError(null);
          }}
        />
        <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => void upload()}>
          {uploading ? t('올리는 중…') : t('드라이버 올리기')}
        </Button>
      </div>
      {uploadError && <p role="alert" className="mt-2 text-destructive">{uploadError}</p>}
      <p className="mt-2 text-xs">{t('직접 넣으려면 받은 jar 를 설치 폴더의 app 폴더(varsql.war 와 같은 곳)에 넣고 서버를 다시 시작합니다. Tomcat 에 올렸다면 Tomcat 의 lib 폴더에 넣습니다.')}</p>
    </div>
  );
}

function validateRetention(value: string): string | undefined {
  return /^\d+$/.test(value.trim()) ? undefined : t('0 이상의 숫자를 입력하세요.');
}

/** 로그인 화면 주소(설치 완료 안내에 보여 준다) */
function loginUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/+$/, '')}/login`;
}

/** 설치할 때 서버가 거치는 단계(AppSetupService 의 순서). 예제 DB 는 만들 때만 */
function installStages(useTestDb: boolean): { stage: InstallStage; label: string }[] {
  const stages: { stage: InstallStage; label: string }[] = [
    { stage: 'CONFIG', label: t('설정 파일 만들기') },
    { stage: 'META_DB', label: t('메타 DB 만들기') },
    { stage: 'ADMIN', label: t('관리자 계정 만들기') },
  ];
  if (useTestDb) stages.push({ stage: 'TEST_DB', label: t('예제 DB 만들기') });
  return stages;
}

/** 진행률(%). 진행 중인 단계는 절반만 한 것으로 본다 */
export function progressPercent(progress: InstallProgress | null, total: number): number {
  if (!progress || progress.step < 1) return 0;
  if (progress.state === 'DONE') return 100;
  return Math.min(99, Math.round(((progress.step - 0.5) / total) * 100));
}

/** 설치 진행 상태: 진행 막대 + 단계별 상태 */
function InstallProgressView({ progress, useTestDb }: { progress: InstallProgress | null; useTestDb: boolean }) {
  const stages = installStages(useTestDb);
  const step = progress?.step ?? 0;
  const percent = progressPercent(progress, stages.length);
  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4" role="status">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium">{t('설치하고 있습니다. 1~2분 걸릴 수 있으니 화면을 닫지 마세요.')}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground">{`${percent}%`}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={t('설치 진행 상태')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${percent}%` }} />
      </div>
      <ol className="flex flex-col gap-1.5 text-sm">
        {stages.map((item, index) => {
          const number = index + 1;
          const finished = number < step;
          const running = number === step;
          return (
            <li key={item.stage} className={cn('flex items-center gap-2', !finished && !running && 'text-muted-foreground')} aria-current={running ? 'step' : undefined}>
              {finished && <Check className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
              {running && <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden="true" />}
              {!finished && !running && <Circle className="size-4 opacity-40" aria-hidden="true" />}
              <span className={cn(running && 'font-medium')}>{item.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

type Load = { state: 'loading' } | { state: 'ready'; installRoot: string; isInstall: boolean; dbTypes: SetupDbType[] } | { state: 'installed' };

/** 왼쪽 단계 목록. 이미 지나온 단계는 눌러서 돌아갈 수 있다 */
function StepList({ steps, step, maxStep, disabled, onSelect }: { steps: StepInfo[]; step: number; maxStep: number; disabled: boolean; onSelect: (step: number) => void }) {
  return (
    <ol className="flex gap-1 lg:flex-col lg:gap-0.5" aria-label={t('설치 단계')}>
      {steps.map((info, index) => {
        const number = index + 1;
        const done = number < step || step === DONE_STEP;
        const current = number === step;
        const reachable = !disabled && step !== DONE_STEP && step > 0 && number <= maxStep && !current;
        return (
          <li key={info.label} className="min-w-0 flex-1 lg:flex-none" aria-current={current ? 'step' : undefined}>
            <button
              type="button"
              disabled={!reachable}
              onClick={() => onSelect(number)}
              className={cn(
                'flex w-full flex-col items-center gap-1 rounded-md px-1 py-1.5 text-xs lg:flex-row lg:gap-2.5 lg:px-2 lg:py-2 lg:text-sm',
                reachable && 'hover:bg-accent',
                current && 'bg-background font-medium shadow-xs',
                !current && !done && 'text-muted-foreground',
              )}
            >
              <span className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs',
                done && 'border-primary bg-primary text-primary-foreground',
                current && 'border-primary text-primary',
              )}
              >
                {done ? <Check className="size-3.5" aria-hidden="true" /> : number}
              </span>
              <span className="truncate">{info.label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** 설치 화면 틀: 왼쪽(좁은 화면은 위) 단계 목록, 오른쪽 내용 */
function SetupShell({ side, title, description, children }: { side: ReactNode; title: string; description?: string; children: ReactNode }) {
  return (
    <div className="flex min-h-full items-center justify-center overflow-auto bg-muted/40 p-4">
      <div className="flex w-full max-w-4xl flex-col overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm lg:min-h-[34rem] lg:flex-row">
        <aside className="flex flex-col gap-4 border-b bg-muted/50 p-4 lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r lg:p-5">
          <div className="flex items-center gap-2">
            <Database className="size-6" aria-hidden="true" />
            <span className="text-base font-semibold">{t('VarSQL 설치')}</span>
          </div>
          {side}
        </aside>
        <main className="flex min-w-0 flex-1 flex-col gap-5 p-5 lg:p-8">
          <header className="flex flex-col gap-1">
            <h1 className="text-lg font-semibold leading-tight">{title}</h1>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </header>
          {children}
        </main>
      </div>
    </div>
  );
}

/** 비밀번호 입력 + 보기 / 숨기기 버튼 */
function PasswordInput({ visible, onToggle, ...props }: ComponentProps<typeof Input> & { visible: boolean; onToggle: () => void }) {
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} className="pr-9" />
      <button
        type="button"
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={visible ? t('비밀번호 숨기기') : t('비밀번호 보기')}
        aria-pressed={visible}
        onClick={onToggle}
      >
        {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

/** 예 / 아니오 선택 카드 */
function ChoiceField({ name, legend, description, value, yesLabel, noLabel, onChange }: { name: string; legend: string; description: string; value: YesNo; yesLabel: string; noLabel: string; onChange: (value: YesNo) => void }) {
  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border p-4">
      <legend className="px-1 text-sm font-medium">{legend}</legend>
      <p className="text-sm text-muted-foreground">{description}</p>
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm" role="radiogroup" aria-label={legend}>
        <label className="flex items-center gap-2">
          <input type="radio" name={name} value="Y" checked={value === 'Y'} onChange={() => onChange('Y')} />
          {yesLabel}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name={name} value="N" checked={value === 'N'} onChange={() => onChange('N')} />
          {noLabel}
        </label>
      </div>
    </fieldset>
  );
}

/** 확인 단계의 묶음: 제목 + 수정 버튼 + 항목 */
function ReviewSection({ title, disabled, onEdit, children }: { title: string; disabled: boolean; onEdit: () => void; children: ReactNode }) {
  return (
    <section className="rounded-lg border">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5">
        <h2 className="text-sm font-medium">{title}</h2>
        <Button type="button" variant="ghost" size="sm" aria-label={t('{0} 수정', title)} disabled={disabled} onClick={onEdit}>{t('수정')}</Button>
      </div>
      <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 px-3 py-2 text-sm">{children}</dl>
    </section>
  );
}

function ReviewItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-all">{children}</dd>
    </>
  );
}

/** 처음 설치 화면. 설치 전 서버(AppSetupController 가 있을 때)에서만 동작한다 */
export default function SetupPage() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [step, setStep] = useState(0);
  // 지금까지 가 본 가장 먼 단계. 그 안에서는 단계 목록으로 오갈 수 있다
  const [maxStep, setMaxStep] = useState(1);
  const [account, setAccount] = useState<Account>({ id: 'admin', name: t('관리자'), email: '', pw: '', confirmPw: '' });
  const [accountErrors, setAccountErrors] = useState<AccountErrors>({});
  const [showPw, setShowPw] = useState(false);
  const [dataPath, setDataPath] = useState('');
  const [charset, setCharset] = useState('UTF-8');
  const [retention, setRetention] = useState('30');
  const [retentionError, setRetentionError] = useState<string>();
  const [dataPathError, setDataPathError] = useState<string>();
  const [dbTypeName, setDbTypeName] = useState(DEFAULT_DB_TYPE.type);
  const [dbInput, setDbInput] = useState<DbInput>({ url: '', username: '', pw: '', confirmPw: '' });
  const [dbErrors, setDbErrors] = useState<DbErrors>({});
  const [showDbPw, setShowDbPw] = useState(false);
  const [useTestDb, setUseTestDb] = useState<YesNo>('Y');
  // 로그인 추가 인증(OTP). 기본은 사용 안 함
  const [useOtp, setUseOtp] = useState<YesNo>('N');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [restart, setRestart] = useState<RestartState | 'checking' | null>(null);
  const [progress, setProgress] = useState<InstallProgress | null>(null);

  // 설치하는 동안 진행 상태를 읽는다. 읽지 못해도 설치 요청의 결과로 끝을 알 수 있어 무시한다
  useEffect(() => {
    if (!submitting) return;
    let active = true;
    const read = () => {
      fetchInstallProgress().then((value) => active && setProgress(value)).catch(() => {});
    };
    read();
    const timer = window.setInterval(read, PROGRESS_INTERVAL);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [submitting]);

  useEffect(() => {
    let active = true;
    fetchSetupInfo()
      .then((info) => {
        if (!active) return;
        setLoad({ state: 'ready', installRoot: info.installRoot, isInstall: info.isInstall, dbTypes: info.dbTypes?.length ? info.dbTypes : [DEFAULT_DB_TYPE] });
        setDataPath(info.installRoot ?? '');
      })
      // 설치가 끝난 서버에는 설치 API 가 없다
      .catch(() => active && setLoad({ state: 'installed' }));
    return () => {
      active = false;
    };
  }, []);

  const changeAccount = (field: keyof Account, value: string) => {
    setAccount((prev) => ({ ...prev, [field]: value }));
    setAccountErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  /** 입력을 벗어날 때 그 항목만 검사한다(빈 값은 다음 단계로 갈 때 알린다) */
  const blurAccount = (field: keyof Account) => {
    if (account[field] === '') return;
    setAccountErrors((prev) => ({ ...prev, [field]: validateAccount(account)[field] }));
  };

  const changeDataPath = (value: string) => {
    setDataPath(value);
    setDataPathError(undefined);
  };

  const dbTypes = load.state === 'ready' ? load.dbTypes : [DEFAULT_DB_TYPE];
  /** 드라이버를 올린 뒤 서버가 돌려준 목록으로 바꾼다(드라이버 없음 표시와 오류를 지운다) */
  const applyDbTypes = (next: SetupDbType[]) => {
    if (next.length === 0) return;
    setLoad((prev) => (prev.state === 'ready' ? { ...prev, dbTypes: next } : prev));
    setDbErrors((prev) => ({ ...prev, type: undefined }));
  };
  const dbType = dbTypes.find((item) => item.type === dbTypeName) ?? dbTypes[0];

  /** 종류를 바꾸면 주소를 그 종류의 예시로 채운다(직접 고친 주소가 있어도 종류와 맞지 않으므로 바꾼다) */
  const changeDbType = (type: string) => {
    const next = dbTypes.find((item) => item.type === type) ?? dbTypes[0];
    setDbTypeName(next.type);
    // 비밀번호는 종류마다 뜻이 다르므로(H2: 새로 정함, 다른 DB: 이미 있는 계정) 지운다
    setDbInput((prev) => ({ ...prev, url: next.urlExample ?? '', pw: '', confirmPw: '' }));
    setDbErrors({});
  };

  const changeDbInput = (field: keyof DbInput, value: string) => {
    setDbInput((prev) => ({ ...prev, [field]: value }));
    setDbErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const changeRetention = (value: string) => {
    setRetention(value);
    setRetentionError(undefined);
  };

  /** 지금 단계의 입력을 검사한다. 오류가 있으면 false */
  const validateStep = (): boolean => {
    if (step === 1) {
      const errors = validateAccount(account);
      setAccountErrors(errors);
      return !hasErrors(errors);
    }
    if (step === 2) {
      // 업로드 경로(file.upload.path)를 이 경로 아래에 만든다. 비우면 상대 경로가 되므로 필수
      const pathErr = required(dataPath);
      const retentionErr = validateRetention(retention);
      const dbErr = validateDb(dbType, dbInput);
      setDataPathError(pathErr);
      setRetentionError(retentionErr);
      setDbErrors(dbErr);
      return !pathErr && !retentionErr && !hasErrors(dbErr);
    }
    return true;
  };

  const goStep = (target: number) => {
    setError(null);
    // 앞 단계로 갈 때만 지금 단계를 검사한다
    if (target > step && !validateStep()) return;
    setStep(target);
    setMaxStep((value) => Math.max(value, target));
  };

  const onInstall = async (event: FormEvent) => {
    event.preventDefault();
    // 마지막 단계 전에 Enter 를 누르면 다음 단계로만 간다
    if (step < LAST_STEP) {
      goStep(step + 1);
      return;
    }
    setError(null);
    setProgress(null);
    setSubmitting(true);
    try {
      await install({
        userInfo: { ...account, id: account.id.trim(), name: account.name.trim(), email: account.email.trim(), lang: getLang() },
        appInfo: { charset, fileRetentionPeriod: Number(retention.trim()), dataPath: dataPath.trim(), useTestDb, useOtp },
        dbInfo: dbType.embedded
          ? { type: dbType.type, pw: dbInput.pw, confirmPw: dbInput.confirmPw }
          : { type: dbType.type, url: dbInput.url.trim(), username: dbInput.username.trim(), pw: dbInput.pw },
      });
      setStep(DONE_STEP);
    } catch (e) {
      setError((e as Error).message || t('설치하지 못했습니다.'));
    } finally {
      setSubmitting(false);
    }
  };

  const onCheckRestart = async () => {
    setRestart('checking');
    setRestart(await checkRestart());
  };

  if (load.state === 'loading') {
    return <AuthLayout title={t('VarSQL 설치')}><LoadingView compact className="py-6" /></AuthLayout>;
  }

  if (load.state === 'installed') {
    return (
      <AuthLayout title={t('VarSQL 설치')} footer={<Link className="text-primary underline-offset-4 hover:underline" to="/login">{t('로그인 화면으로')}</Link>}>
        <FormAlert type="info">{t('이미 설치된 서버입니다.')}</FormAlert>
      </AuthLayout>
    );
  }

  const steps = stepInfos();
  const done = load.isInstall || step === DONE_STEP;
  const pathInfo = (
    <div className="mt-auto hidden flex-col gap-1 text-xs text-muted-foreground lg:flex">
      <span>{t('설치 경로')}</span>
      <code className="break-all rounded bg-muted px-1.5 py-1 text-foreground">{load.installRoot}</code>
    </div>
  );
  const side = (
    <>
      <StepList steps={steps} step={done ? DONE_STEP : step} maxStep={maxStep} disabled={submitting} onSelect={goStep} />
      {/* 시작 화면은 본문에 설치 경로가 있다 */}
      {(done || step > 0) && pathInfo}
    </>
  );

  if (done) {
    // 이 화면에서 설치한 경우에만 입력한 내용을 안다(isInstall: 설정 파일만 있고 다시 시작하지 않은 서버)
    const installedHere = step === DONE_STEP;
    return (
      <SetupShell side={side} title={t('설치 완료')} description={t('아래 순서대로 진행하면 VarSQL 을 사용할 수 있습니다.')}>
        <FormAlert type="success">{t('설치가 끝났습니다. 서버를 다시 시작한 뒤 관리자 계정으로 로그인하세요.')}</FormAlert>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
          <li>{t('VarSQL 서버(WAS)를 다시 시작합니다. 다시 시작해야 설치한 설정으로 동작합니다.')}</li>
          <li>
            {t('로그인 화면을 엽니다.')}
            {' '}
            <code className="break-all rounded bg-muted px-1">{loginUrl()}</code>
          </li>
          <li>{installedHere ? t('관리자 계정({0})으로 로그인합니다.', account.id.trim()) : t('설치할 때 만든 관리자 계정으로 로그인합니다.')}</li>
          {installedHere && useOtp === 'Y' && <li>{t('처음 로그인할 때 휴대폰 인증 앱(Google Authenticator 등)을 등록합니다.')}</li>}
          {installedHere && <li>{t('AI 기능을 쓰려면 관리자 화면의 AI 설정에서 API Key 를 등록합니다.')}</li>}
        </ol>
        {installedHere && (
          <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm">
            <ReviewItem label={t('설치 경로')}>{load.installRoot}</ReviewItem>
            <ReviewItem label={t('데이터 경로')}>{dataPath.trim()}</ReviewItem>
            <ReviewItem label={t('추가 인증(OTP)')}>{useOtp === 'Y' ? t('사용') : t('사용 안 함')}</ReviewItem>
            <ReviewItem label={t('예제 DB')}>{useTestDb === 'Y' ? t('만들었습니다(testdb)') : t('만들지 않았습니다')}</ReviewItem>
          </dl>
        )}
        {restart === 'waiting' && <FormAlert type="info">{t('아직 다시 시작되지 않았습니다. 서버를 다시 시작한 뒤 확인하세요.')}</FormAlert>}
        {restart === 'down' && <FormAlert type="info">{t('서버가 응답하지 않습니다. 시작이 끝난 뒤 다시 확인하세요.')}</FormAlert>}
        {restart === 'installed' && <FormAlert type="success">{t('서버가 다시 시작되었습니다. 로그인할 수 있습니다.')}</FormAlert>}
        <div className="mt-auto flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" disabled={restart === 'checking'} onClick={onCheckRestart}>
            {restart === 'checking' ? t('확인 중…') : t('다시 시작 확인')}
          </Button>
          {restart === 'installed' && (
            // 설치 모드에서 읽은 화면 상태를 버리도록 새로 읽는다
            <Button type="button" onClick={() => window.location.assign(loginUrl())}>{t('로그인 화면으로')}</Button>
          )}
        </div>
      </SetupShell>
    );
  }

  if (step === 0) {
    return (
      <SetupShell side={side} title={t('VarSQL 설치를 시작합니다')} description={t('몇 가지 정보만 입력하면 설치가 끝납니다.')}>
        <ul className="flex flex-col gap-2 text-sm">
          {steps.map((info) => (
            <li key={info.label} className="flex items-start gap-2">
              <Circle className="mt-1.5 size-2 shrink-0 fill-current text-muted-foreground" aria-hidden="true" />
              <span>
                <span className="font-medium">{info.label}</span>
                <span className="text-muted-foreground">{` — ${info.description}`}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">{t('설치 경로')}</span>
          <code className="break-all rounded bg-muted px-2 py-1.5">{load.installRoot}</code>
          <span className="text-xs text-muted-foreground">{t('설정 파일이 이 경로에 만들어집니다. 메타 DB 를 H2 로 두면 DB 파일도 여기에 만들어집니다.')}</span>
        </div>
        <FormField id="setup-lang" label={t('화면 언어')} hint={t('언어를 바꾸면 화면을 다시 읽습니다.')} className="max-w-xs">
          {(aria) => (
            <Select {...aria} value={getLang()} onChange={(e) => changeLanguage(e.target.value)}>
              {LANGUAGES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          )}
        </FormField>
        <div className="mt-auto flex justify-end">
          <Button onClick={() => goStep(1)}>{t('설치 시작')}</Button>
        </div>
      </SetupShell>
    );
  }

  const current = steps[step - 1];
  const rules = passwordRules(account.pw, account.id);

  return (
    <SetupShell side={side} title={step === LAST_STEP ? t('설치 내용 확인') : current.label} description={current.description}>
      <form className="flex flex-1 flex-col gap-4" onSubmit={onInstall} noValidate>
        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="setup-id" label={t('아이디')} required error={accountErrors.id}>
              {(aria) => <Input {...aria} autoFocus autoComplete="username" value={account.id} onChange={(e) => changeAccount('id', e.target.value)} onBlur={() => blurAccount('id')} />}
            </FormField>
            <FormField id="setup-name" label={t('이름')} required error={accountErrors.name}>
              {(aria) => <Input {...aria} value={account.name} onChange={(e) => changeAccount('name', e.target.value)} onBlur={() => blurAccount('name')} />}
            </FormField>
            <FormField id="setup-email" label={t('이메일')} required error={accountErrors.email} className="sm:col-span-2">
              {(aria) => <Input {...aria} type="email" autoComplete="email" value={account.email} onChange={(e) => changeAccount('email', e.target.value)} onBlur={() => blurAccount('email')} />}
            </FormField>
            <FormField id="setup-pw" label={t('비밀번호')} required error={accountErrors.pw}>
              {(aria) => <PasswordInput {...aria} visible={showPw} onToggle={() => setShowPw((value) => !value)} autoComplete="new-password" value={account.pw} onChange={(e) => changeAccount('pw', e.target.value)} onBlur={() => blurAccount('pw')} />}
            </FormField>
            <FormField id="setup-confirm-pw" label={t('비밀번호 확인')} required error={accountErrors.confirmPw}>
              {(aria) => <PasswordInput {...aria} visible={showPw} onToggle={() => setShowPw((value) => !value)} autoComplete="new-password" value={account.confirmPw} onChange={(e) => changeAccount('confirmPw', e.target.value)} onBlur={() => blurAccount('confirmPw')} />}
            </FormField>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs sm:col-span-2" aria-label={t('비밀번호 규칙')}>
              {rules.map((rule) => (
                <li key={rule.label} className={cn('flex items-center gap-1', rule.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground')}>
                  <Check className={cn('size-3.5', !rule.ok && 'opacity-40')} aria-hidden="true" />
                  {rule.label}
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="setup-data-path" label={t('데이터 경로')} required error={dataPathError} hint={t('업로드 파일을 저장할 경로입니다. 기본값은 설치 경로입니다.')} className="sm:col-span-2">
              {(aria) => <Input {...aria} autoFocus value={dataPath} onChange={(e) => changeDataPath(e.target.value)} />}
            </FormField>
            <FormField id="setup-charset" label={t('문자셋')}>
              {(aria) => (
                <Select {...aria} value={charset} onChange={(e) => setCharset(e.target.value)}>
                  {CHARSETS.map((item) => <option key={item} value={item}>{item}</option>)}
                </Select>
              )}
            </FormField>
            <FormField id="setup-retention" label={t('파일 보관 기간(일)')} error={retentionError} hint={t('내보내기 / 가져오기 파일을 보관하는 기간입니다.')}>
              {(aria) => <Input {...aria} inputMode="numeric" value={retention} onChange={(e) => changeRetention(e.target.value)} onBlur={() => setRetentionError(validateRetention(retention))} />}
            </FormField>
            <FormField
              id="setup-db-type"
              label={t('메타 DB 유형')}
              error={dbErrors.type}
              hint={dbType.embedded ? t('VarSQL 의 사용자 · 접속 정보 등을 저장하는 DB 입니다. H2 는 비밀번호만 정하면 됩니다.') : t('비어 있는 DB(스키마)와 테이블을 만들 수 있는 계정을 미리 준비하세요.')}
              className="sm:col-span-2"
            >
              {(aria) => (
                <Select {...aria} value={dbType.type} onChange={(e) => changeDbType(e.target.value)}>
                  {dbTypes.map((item) => <option key={item.type} value={item.type}>{item.driverAvailable ? item.label : t('{0} (드라이버 없음)', item.label)}</option>)}
                </Select>
              )}
            </FormField>
            {dbType.embedded && (
              <>
                <FormField id="setup-db-pw" label={t('DB 비밀번호')} required error={dbErrors.pw} hint={t('H2 DB 에 새로 정할 비밀번호입니다. 설정 파일(db.xml)에 암호화해서 저장합니다.')}>
                  {(aria) => <PasswordInput {...aria} visible={showDbPw} onToggle={() => setShowDbPw((value) => !value)} autoComplete="new-password" value={dbInput.pw} onChange={(e) => changeDbInput('pw', e.target.value)} />}
                </FormField>
                <FormField id="setup-db-confirm-pw" label={t('DB 비밀번호 확인')} required error={dbErrors.confirmPw}>
                  {(aria) => <PasswordInput {...aria} visible={showDbPw} onToggle={() => setShowDbPw((value) => !value)} autoComplete="new-password" value={dbInput.confirmPw} onChange={(e) => changeDbInput('confirmPw', e.target.value)} />}
                </FormField>
              </>
            )}
            {!dbType.embedded && (
              <>
                <div className="sm:col-span-2"><DriverGuide key={dbType.type} dbType={dbType} onUploaded={applyDbTypes} /></div>
                <FormField id="setup-db-url" label={t('JDBC URL')} required error={dbErrors.url} className="sm:col-span-2">
                  {(aria) => <Input {...aria} spellCheck={false} value={dbInput.url} onChange={(e) => changeDbInput('url', e.target.value)} />}
                </FormField>
                <FormField id="setup-db-username" label={t('DB 계정')} required error={dbErrors.username}>
                  {(aria) => <Input {...aria} autoComplete="off" value={dbInput.username} onChange={(e) => changeDbInput('username', e.target.value)} />}
                </FormField>
                <FormField id="setup-db-pw" label={t('DB 비밀번호')} error={dbErrors.pw} hint={t('설정 파일(db.xml)에 암호화해서 저장합니다.')}>
                  {(aria) => <PasswordInput {...aria} visible={showDbPw} onToggle={() => setShowDbPw((value) => !value)} autoComplete="new-password" value={dbInput.pw} onChange={(e) => changeDbInput('pw', e.target.value)} />}
                </FormField>
              </>
            )}
          </div>
        )}

        {step === 3 && (
          <>
            <ChoiceField
              name="useOtp"
              legend={t('추가 인증(OTP)')}
              description={t('비밀번호를 확인한 뒤 휴대폰 인증 앱(Google Authenticator 등)의 6자리 코드를 한 번 더 확인합니다.')}
              value={useOtp}
              yesLabel={t('사용')}
              noLabel={t('사용 안 함')}
              onChange={setUseOtp}
            />
            {useOtp === 'Y'
              ? <FormAlert type="info">{t('관리자를 포함한 모든 사용자가 처음 로그인할 때 인증 앱을 등록해야 합니다. 사용자별 예외는 매니저 화면의 사용자 관리에서 정합니다.')}</FormAlert>
              : <p className="text-sm text-muted-foreground">{t('설치한 뒤에도 설정 파일(varsql.properties)의 varsql.login.otp.enabled 값을 true 로 바꾸고 서버를 다시 시작하면 쓸 수 있습니다.')}</p>}
          </>
        )}

        {step === 4 && (
          <ChoiceField
            name="useTestDb"
            legend={t('예제 DB')}
            description={t('SQL 을 바로 써 볼 수 있는 예제 DB(testdb, H2)를 함께 만듭니다.')}
            value={useTestDb}
            yesLabel={t('만들기')}
            noLabel={t('만들지 않기')}
            onChange={setUseTestDb}
          />
        )}

        {/* 설치하는 동안에는 확인 목록 대신 진행 상태만 보여 준다 */}
        {step === LAST_STEP && submitting && <InstallProgressView progress={progress} useTestDb={useTestDb === 'Y'} />}

        {step === LAST_STEP && !submitting && (
          <div className="flex flex-col gap-3">
            <ReviewSection title={steps[0].label} disabled={submitting} onEdit={() => goStep(1)}>
              <ReviewItem label={t('아이디')}>{account.id}</ReviewItem>
              <ReviewItem label={t('이름')}>{account.name}</ReviewItem>
              <ReviewItem label={t('이메일')}>{account.email}</ReviewItem>
            </ReviewSection>
            <ReviewSection title={steps[1].label} disabled={submitting} onEdit={() => goStep(2)}>
              <ReviewItem label={t('데이터 경로')}>{dataPath}</ReviewItem>
              <ReviewItem label={t('문자셋')}>{charset}</ReviewItem>
              <ReviewItem label={t('파일 보관 기간')}>{t('{0}일', retention)}</ReviewItem>
              <ReviewItem label={t('메타 DB 유형')}>{dbType.label}</ReviewItem>
              {!dbType.embedded && <ReviewItem label={t('JDBC URL')}>{dbInput.url.trim()}</ReviewItem>}
              {!dbType.embedded && <ReviewItem label={t('DB 계정')}>{dbInput.username.trim()}</ReviewItem>}
            </ReviewSection>
            <ReviewSection title={steps[2].label} disabled={submitting} onEdit={() => goStep(3)}>
              <ReviewItem label={t('추가 인증(OTP)')}>{useOtp === 'Y' ? t('사용') : t('사용 안 함')}</ReviewItem>
            </ReviewSection>
            <ReviewSection title={steps[3].label} disabled={submitting} onEdit={() => goStep(4)}>
              <ReviewItem label={t('예제 DB')}>{useTestDb === 'Y' ? t('만들기') : t('만들지 않기')}</ReviewItem>
            </ReviewSection>
            <p className="text-sm text-muted-foreground">{t('설치가 끝나면 서버를 다시 시작해야 합니다.')}</p>
          </div>
        )}

        {error && <FormAlert type="error">{error}</FormAlert>}

        <div className="mt-auto flex justify-between gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => goStep(step - 1)} disabled={submitting}>{t('이전')}</Button>
          {/* Enter 도 같은 동작: 마지막 단계 전에는 다음 단계, 마지막 단계에서는 설치(onInstall) */}
          <Button type="submit" disabled={submitting}>{step < LAST_STEP ? t('다음') : (submitting ? t('설치 중…') : t('설치'))}</Button>
        </div>
      </form>
    </SetupShell>
  );
}
