import type { FormEvent } from 'react';
import type { SetupConfig } from './apis';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { FormField } from '@/common/components/form/FormField';
import { LoadingView } from '@/common/components/StatusView';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Select } from '@/common/components/ui/select';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { differentFromId, email, firstError, hasErrors, identical, lengthBetween, minLength, numberAndChar, required } from '@/common/utils/validate';
import { AuthLayout, FormAlert } from '@/layouts/AuthLayout';
import { fetchSetupInfo, install } from './apis';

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

const STEPS = [t('관리자 계정'), t('사이트 설정'), t('예제 DB'), t('설치')] as const;

type Account = SetupConfig['userInfo'];
type AccountErrors = Partial<Record<keyof Account, string>>;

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

function validateRetention(value: string): string | undefined {
  return /^\d+$/.test(value.trim()) ? undefined : t('0 이상의 숫자를 입력하세요.');
}

type Load = { state: 'loading' } | { state: 'ready'; installRoot: string; isInstall: boolean } | { state: 'installed' };

/** 처음 설치 화면. 설치 전 서버(AppSetupController 가 있을 때)에서만 동작한다 */
export default function SetupPage() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  // 0: 시작, 1~4: STEPS, 5: 완료
  const [step, setStep] = useState(0);
  const [account, setAccount] = useState<Account>({ id: 'admin', name: t('관리자'), email: '', pw: '', confirmPw: '' });
  const [accountErrors, setAccountErrors] = useState<AccountErrors>({});
  const [dataPath, setDataPath] = useState('');
  const [charset, setCharset] = useState('UTF-8');
  const [retention, setRetention] = useState('30');
  const [retentionError, setRetentionError] = useState<string>();
  const [dataPathError, setDataPathError] = useState<string>();
  const [useTestDb, setUseTestDb] = useState<'Y' | 'N'>('Y');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetchSetupInfo()
      .then((info) => {
        if (!active) return;
        setLoad({ state: 'ready', installRoot: info.installRoot, isInstall: info.isInstall });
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

  const changeDataPath = (value: string) => {
    setDataPath(value);
    setDataPathError(undefined);
  };

  const changeRetention = (value: string) => {
    setRetention(value);
    setRetentionError(undefined);
  };

  const next = () => {
    setError(null);
    if (step === 1) {
      const errors = validateAccount(account);
      setAccountErrors(errors);
      if (hasErrors(errors)) return;
    }
    if (step === 2) {
      // 업로드 경로(file.upload.path)를 이 경로 아래에 만든다. 비우면 상대 경로가 되므로 필수
      const pathErr = required(dataPath);
      const retentionErr = validateRetention(retention);
      setDataPathError(pathErr);
      setRetentionError(retentionErr);
      if (pathErr || retentionErr) return;
    }
    setStep((value) => value + 1);
  };

  const onInstall = async (event: FormEvent) => {
    event.preventDefault();
    // 마지막 단계 전에 Enter 를 누르면 다음 단계로만 간다
    if (step < 4) {
      next();
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await install({
        userInfo: { ...account, id: account.id.trim(), name: account.name.trim(), email: account.email.trim() },
        appInfo: { charset, fileRetentionPeriod: Number(retention.trim()), dataPath: dataPath.trim(), useTestDb },
        dbInfo: { type: 'H2' },
      });
      setStep(5);
    } catch (e) {
      setError((e as Error).message || t('설치하지 못했습니다.'));
    } finally {
      setSubmitting(false);
    }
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

  if (load.isInstall || step === 5) {
    return (
      <AuthLayout title={t('설치 완료')}>
        <FormAlert type="success">{t('설치가 끝났습니다. 서버를 다시 시작한 뒤 관리자 계정으로 로그인하세요.')}</FormAlert>
      </AuthLayout>
    );
  }

  if (step === 0) {
    return (
      <AuthLayout title={t('VarSQL 설치')} description={t('환영합니다.')} size="md">
        <p className="text-sm text-muted-foreground">
          {t('설치 경로:{0}', ' ')}
          <code className="break-all rounded bg-muted px-1">{load.installRoot}</code>
        </p>
        <Button onClick={() => setStep(1)}>{t('설치 시작')}</Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('VarSQL 설치')} size="md">
      <ol className="flex items-center justify-between gap-2 text-xs" aria-label={t('설치 단계')}>
        {STEPS.map((label, index) => {
          const current = index + 1;
          return (
            <li key={label} className="flex flex-1 flex-col items-center gap-1" aria-current={current === step ? 'step' : undefined}>
              <span className={cn(
                'flex size-6 items-center justify-center rounded-full border',
                current < step && 'border-primary bg-primary text-primary-foreground',
                current === step && 'border-primary text-primary',
                current > step && 'text-muted-foreground',
              )}
              >
                {current < step ? <Check className="size-3.5" aria-hidden="true" /> : current}
              </span>
              <span className={cn(current === step ? 'font-medium' : 'text-muted-foreground')}>{label}</span>
            </li>
          );
        })}
      </ol>

      <form className="flex flex-col gap-4" onSubmit={onInstall} noValidate>
        {step === 1 && (
          <fieldset className="flex flex-col gap-4">
            <legend className="mb-2 text-sm font-medium">{t('관리자 계정 설정')}</legend>
            <FormField id="setup-id" label={t('아이디')} required error={accountErrors.id}>
              {(aria) => <Input {...aria} autoComplete="username" value={account.id} onChange={(e) => changeAccount('id', e.target.value)} />}
            </FormField>
            <FormField id="setup-name" label={t('이름')} required error={accountErrors.name}>
              {(aria) => <Input {...aria} value={account.name} onChange={(e) => changeAccount('name', e.target.value)} />}
            </FormField>
            <FormField id="setup-email" label={t('이메일')} required error={accountErrors.email}>
              {(aria) => <Input {...aria} type="email" autoComplete="email" value={account.email} onChange={(e) => changeAccount('email', e.target.value)} />}
            </FormField>
            <FormField id="setup-pw" label={t('비밀번호')} required error={accountErrors.pw} hint={t('3자 이상, 숫자와 문자를 함께, 아이디와 다르게 입력하세요.')}>
              {(aria) => <Input {...aria} type="password" autoComplete="new-password" value={account.pw} onChange={(e) => changeAccount('pw', e.target.value)} />}
            </FormField>
            <FormField id="setup-confirm-pw" label={t('비밀번호 확인')} required error={accountErrors.confirmPw}>
              {(aria) => <Input {...aria} type="password" autoComplete="new-password" value={account.confirmPw} onChange={(e) => changeAccount('confirmPw', e.target.value)} />}
            </FormField>
          </fieldset>
        )}

        {step === 2 && (
          <fieldset className="flex flex-col gap-4">
            <legend className="mb-2 text-sm font-medium">{t('사이트 설정')}</legend>
            <FormField id="setup-data-path" label={t('데이터 경로')} required error={dataPathError} hint={t('업로드 파일을 저장할 경로입니다. 기본값은 설치 경로입니다.')}>
              {(aria) => <Input {...aria} value={dataPath} onChange={(e) => changeDataPath(e.target.value)} />}
            </FormField>
            <FormField id="setup-charset" label={t('문자셋')}>
              {(aria) => (
                <Select {...aria} value={charset} onChange={(e) => setCharset(e.target.value)}>
                  {CHARSETS.map((item) => <option key={item} value={item}>{item}</option>)}
                </Select>
              )}
            </FormField>
            <FormField id="setup-retention" label={t('파일 보관 기간(일)')} error={retentionError}>
              {(aria) => <Input {...aria} inputMode="numeric" value={retention} onChange={(e) => changeRetention(e.target.value)} />}
            </FormField>
            <FormField id="setup-db-type" label={t('메타 DB 유형')} hint={t('설치 화면에서는 H2 만 지원합니다(기존과 같음).')}>
              {(aria) => <Input {...aria} value="H2" readOnly disabled />}
            </FormField>
          </fieldset>
        )}

        {step === 3 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">{t('예제 DB')}</legend>
            <p className="text-sm text-muted-foreground">{t('SQL 을 바로 써 볼 수 있는 예제 DB(testdb, H2)를 함께 만듭니다.')}</p>
            <div className="flex gap-6 text-sm" role="radiogroup" aria-label={t('예제 DB 만들기')}>
              <label className="flex items-center gap-2">
                <input type="radio" name="useTestDb" value="Y" checked={useTestDb === 'Y'} onChange={() => setUseTestDb('Y')} />
                {t('만들기')}
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="useTestDb" value="N" checked={useTestDb === 'N'} onChange={() => setUseTestDb('N')} />
                {t('만들지 않기')}
              </label>
            </div>
          </fieldset>
        )}

        {step === 4 && (
          <div className="flex flex-col gap-2 text-sm">
            <h2 className="font-medium">{t('설치 내용 확인')}</h2>
            <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1">
              <dt className="text-muted-foreground">{t('관리자')}</dt>
              <dd>{`${account.name} (${account.id}, ${account.email})`}</dd>
              <dt className="text-muted-foreground">{t('데이터 경로')}</dt>
              <dd className="break-all">{dataPath}</dd>
              <dt className="text-muted-foreground">{t('문자셋')}</dt>
              <dd>{charset}</dd>
              <dt className="text-muted-foreground">{t('파일 보관 기간')}</dt>
              <dd>{t('{0}일', retention)}</dd>
              <dt className="text-muted-foreground">{t('예제 DB')}</dt>
              <dd>{useTestDb === 'Y' ? t('만들기') : t('만들지 않기')}</dd>
            </dl>
            <p className="text-muted-foreground">{t('설치가 끝나면 서버를 다시 시작해야 합니다.')}</p>
          </div>
        )}

        {error && <FormAlert type="error">{error}</FormAlert>}

        <div className="flex justify-between gap-2">
          <Button type="button" variant="outline" onClick={() => setStep((value) => value - 1)} disabled={submitting}>{t('이전')}</Button>
          {/* Enter 도 같은 동작: 마지막 단계 전에는 다음 단계, 마지막 단계에서는 설치(onInstall) */}
          <Button type="submit" disabled={submitting}>{step < 4 ? t('다음') : (submitting ? t('설치 중…') : t('설치'))}</Button>
        </div>
      </form>
    </AuthLayout>
  );
}
