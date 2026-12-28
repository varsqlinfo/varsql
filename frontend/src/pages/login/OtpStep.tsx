import type { FormEvent } from 'react';
import type { LoggedInUser, OtpAction, OtpNext } from './apis';
import { useState } from 'react';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Label } from '@/common/components/ui/label';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { ApiError } from '@/http/api-result';
import { FormAlert } from '@/layouts/AuthLayout';
import { isOtpNext, login } from './apis';
import { otpAuthUri, OtpQrCode } from './OtpQrCode';

/** 코드를 넣는 방법 : 인증 앱 / 이메일 / 복구 코드 / 인증 앱 등록 / 메일 코드로 확인하고 인증 앱 다시 등록 */
type Mode = 'app' | 'email' | 'recovery' | 'setup' | 'enroll';

interface OtpStepProps {
  uid: string;
  password: string;
  rememberMe: boolean;
  /** 비밀번호를 확인하고 받은 첫 응답 */
  first: OtpNext;
  /** 추가 인증까지 끝나 로그인됐다 */
  onDone: (user: LoggedInUser) => void;
  /** 아이디 · 비밀번호 입력으로 돌아간다 */
  onCancel: () => void;
}

/** 처음 보여 줄 방법 */
function firstMode(next: OtpNext): Mode {
  if (next.otpStatus === 'SETUP') return 'setup';
  if (next.appAvailable) return 'app';
  return 'email';
}

const ACTION: Record<Mode, OtpAction> = { app: 'app', email: 'email', recovery: 'recovery', setup: 'confirm', enroll: 'enroll' };

/** 복구 코드는 16진수 24자, 그 밖의 코드는 숫자 6자 */
const isValidCode = (mode: Mode, code: string) => (mode === 'recovery' ? /^[0-9a-f]{24}$/i.test(code) : /^\d{6}$/.test(code));

/**
 * 로그인 추가 인증(OTP) 단계. 비밀번호 확인 뒤에 인증 앱(TOTP) · 이메일 코드 · 복구 코드 가운데 하나를 확인한다.
 * 인증 앱을 아직 등록하지 않았으면 QR 코드와 설정 키를 보여 주고, 앱의 코드로 등록을 확인한다.
 */
export function OtpStep({ uid, password, rememberMe, first, onDone, onCancel }: OtpStepProps) {
  const [next, setNext] = useState(first);
  const [mode, setMode] = useState<Mode>(() => firstMode(first));
  /** 등록 중인 키. 코드가 틀려도(응답에 키가 없다) 같은 키로 다시 확인한다 */
  const [setupKey, setSetupKey] = useState(first.setupKey);
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const usesEmail = mode === 'email' || mode === 'enroll';
  const locked = next.otpStatus === 'LOCKED';
  const unavailable = next.otpStatus === 'UNAVAILABLE' || (!next.appAvailable && !next.emailAvailable && !setupKey);

  /** 서버 응답을 화면에 반영한다 */
  const apply = (result: OtpNext, action: OtpAction) => {
    setNext(result);
    if (result.setupKey) {
      // 등록을 시작했다(처음이거나, 요청 기한이 지나 새로 시작했거나, 메일 코드로 본인 확인을 마쳤다)
      setSetupKey(result.setupKey);
      setMode('setup');
      setCode('');
      setMessage(action === 'enroll' ? { type: 'info', text: t('본인 확인을 마쳤습니다. 새 인증 앱을 등록하세요.') } : null);
      return;
    }
    switch (result.otpStatus) {
      case 'SENT':
        setMessage({ type: 'info', text: t('메일로 인증 코드를 보냈습니다. 5분 안에 입력하세요.') });
        break;
      case 'SEND_FAILED':
        setMessage({ type: 'error', text: t('메일을 보내지 못했습니다. 잠시 뒤 다시 시도하거나 관리자에게 문의하세요.') });
        break;
      case 'RATE_LIMIT':
        setMessage({ type: 'error', text: t('메일을 너무 자주 요청했습니다. 1분 뒤 다시 시도하세요. (10분에 3번까지)') });
        break;
      case 'INVALID':
        setCode('');
        setMessage({ type: 'error', text: t('코드가 맞지 않습니다. 다시 입력하세요.') });
        break;
      case 'LOCKED':
        setCode('');
        setMessage(null);
        break;
      case 'REQUIRED':
        // 요청 기한(10분)이 지나 새로 시작했다
        setCode('');
        setMessage({ type: 'info', text: t('인증 시간이 지나 다시 시작합니다. 코드를 다시 입력하세요.') });
        break;
      default:
        setMessage(null);
    }
  };

  const send = async (action: OtpAction, otpCode?: string) => {
    setBusy(true);
    try {
      const result = await login({ uid, password, rememberMe, otpAction: action, otpCode });
      if (isOtpNext(result)) apply(result, action);
      else onDone(result);
    } catch (e) {
      // 비밀번호가 바뀌었거나 차단된 경우 등
      setMessage({ type: 'error', text: e instanceof ApiError ? e.message : t('로그인하지 못했습니다.') });
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = code.trim();
    if (!isValidCode(mode, value)) {
      setMessage({ type: 'error', text: mode === 'recovery' ? t('복구 코드 24자를 입력하세요.') : t('숫자 6자리 코드를 입력하세요.') });
      return;
    }
    void send(ACTION[mode], value);
  };

  const changeMode = (value: Mode) => {
    setMode(value);
    setCode('');
    setMessage(null);
  };

  /** 고를 수 있는 방법 */
  const modes: { value: Mode; label: string }[] = [
    ...(next.appAvailable ? [{ value: 'app' as const, label: t('인증 앱') }] : []),
    ...(next.emailAvailable ? [{ value: 'email' as const, label: t('이메일 코드') }] : []),
    ...(next.appAvailable ? [{ value: 'recovery' as const, label: t('복구 코드') }] : []),
  ];

  if (locked || unavailable) {
    return (
      <div className="flex flex-col gap-4">
        <FormAlert type="error">
          {locked
            ? t('코드를 여러 번 틀려 추가 인증이 잠겼습니다. 5분 뒤 다시 로그인하세요.')
            : t('사용할 수 있는 추가 인증 수단이 없습니다. 관리자에게 문의하세요.')}
        </FormAlert>
        <Button type="button" variant="outline" onClick={onCancel}>{t('처음으로')}</Button>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate aria-label={t('추가 인증')}>
      {mode === 'setup' && setupKey
        ? (
            <div className="flex flex-col items-center gap-3 text-sm">
              <p className="self-stretch text-muted-foreground">{t('인증 앱(Google Authenticator, Microsoft Authenticator 등)으로 QR 코드를 찍거나 설정 키를 입력한 뒤, 앱에 보이는 6자리 코드를 넣으세요.')}</p>
              <OtpQrCode value={otpAuthUri(uid, setupKey)} label={t('인증 앱 등록 QR 코드')} />
              <div className="flex w-full flex-col gap-1">
                <Label htmlFor="otp-setup-key">{t('설정 키')}</Label>
                <Input id="otp-setup-key" readOnly value={setupKey} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
              </div>
            </div>
          )
        : modes.length > 1 && mode !== 'enroll' && (
          <div role="tablist" aria-label={t('인증 방법')} className="flex gap-1 rounded-md bg-muted p-1">
            {modes.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={mode === item.value}
                className={cn('flex-1 rounded px-2 py-1 text-sm', mode === item.value ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground')}
                onClick={() => changeMode(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

      {mode === 'enroll' && <p className="text-sm text-muted-foreground">{t('인증 앱을 다시 등록하려면 메일로 받은 코드로 본인 확인을 하세요.')}</p>}

      {usesEmail && (
        <Button type="button" variant="outline" disabled={busy} onClick={() => void send('send')}>
          {next.otpStatus === 'SENT' ? t('코드 다시 보내기') : t('메일로 코드 보내기')}
        </Button>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="otp-code">{mode === 'recovery' ? t('복구 코드') : t('인증 코드')}</Label>
        <Input
          id="otp-code"
          name="otpCode"
          autoFocus
          autoComplete="one-time-code"
          inputMode={mode === 'recovery' ? 'text' : 'numeric'}
          maxLength={mode === 'recovery' ? 24 : 6}
          className="font-mono tracking-widest"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        {mode === 'recovery' && <p className="text-xs text-muted-foreground">{t('인증 앱을 등록할 때 받은 복구 코드입니다. 한 번 쓴 코드는 다시 쓸 수 없습니다.')}</p>}
      </div>

      {message && <FormAlert type={message.type}>{message.text}</FormAlert>}

      <Button type="submit" disabled={busy}>
        {busy ? t('확인 중…') : mode === 'setup' ? t('등록하고 로그인') : mode === 'enroll' ? t('본인 확인') : t('확인')}
      </Button>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
        {mode === 'setup' && next.emailAvailable && (
          <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => changeMode('email')}>{t('이메일 코드로 로그인')}</button>
        )}
        {mode !== 'setup' && mode !== 'enroll' && next.canEnroll && (
          <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => changeMode('enroll')}>{t('인증 앱 다시 등록')}</button>
        )}
        {mode === 'enroll' && (
          <button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => changeMode(firstMode(next))}>{t('돌아가기')}</button>
        )}
        <button type="button" className="text-muted-foreground underline-offset-4 hover:underline" onClick={onCancel}>{t('처음으로')}</button>
      </div>
    </form>
  );
}

interface RecoveryCodesProps {
  codes: string[];
  onConfirm: () => void;
}

/** 인증 앱 등록을 마치고 받은 복구 코드. 이 화면에서 한 번만 보인다 */
export function RecoveryCodes({ codes, onConfirm }: RecoveryCodesProps) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex flex-col gap-4 text-sm">
      <FormAlert type="success">{t('인증 앱을 등록했습니다.')}</FormAlert>
      <p className="text-muted-foreground">{t('휴대폰을 쓸 수 없을 때 로그인하는 복구 코드입니다. 코드마다 한 번만 쓸 수 있고, 이 화면을 닫으면 다시 볼 수 없습니다. 안전한 곳에 보관하세요.')}</p>
      <ul aria-label={t('복구 코드')} className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-md border bg-muted/40 p-3 font-mono text-xs">
        {codes.map((item) => <li key={item}>{item}</li>)}
      </ul>
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="flex-1" onClick={() => void copy()}>{copied ? t('복사했습니다') : t('복사')}</Button>
        <Button type="button" className="flex-1" onClick={onConfirm}>{t('보관했습니다. 계속')}</Button>
      </div>
    </div>
  );
}
