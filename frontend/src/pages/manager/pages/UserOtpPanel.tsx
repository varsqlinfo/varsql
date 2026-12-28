import type { ManagedUser, UserOtp } from '../apis';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { fetchUserOtp, resetUserOtp, saveUserOtp } from '../apis';

type Policy = Pick<UserOtp, 'required' | 'totpAllowed' | 'emailAllowed'>;

const POLICY_ITEMS: { name: keyof Policy; label: string; description: string }[] = [
  { name: 'required', label: t('추가 인증 필수'), description: t('끄면 이 사용자는 비밀번호만으로 로그인합니다.') },
  { name: 'totpAllowed', label: t('인증 앱 허용'), description: t('Google · Microsoft Authenticator 등의 6자리 코드') },
  { name: 'emailAllowed', label: t('이메일 코드 허용'), description: t('사용자 메일 주소로 코드를 보냅니다. 메일 서버 설정이 필요합니다.') },
];

/**
 * 사용자의 로그인 추가 인증(OTP) 설정 : 필수 여부 · 허용 수단을 정하고, 등록한 인증 앱을 초기화한다.
 * 정책을 저장한 적이 없는 사용자는 필수 · 인증 앱만 허용이다.
 */
export function UserOtpPanel({ user }: { user: ManagedUser }) {
  const [otp, setOtp] = useState<UserOtp | null>(null);
  const [policy, setPolicy] = useState<Policy>({ required: true, totpAllowed: true, emailAllowed: false });
  const [busy, setBusy] = useState(false);

  const apply = (value: UserOtp) => {
    setOtp(value);
    setPolicy({ required: value.required, totpAllowed: value.totpAllowed, emailAllowed: value.emailAllowed });
  };

  useEffect(() => {
    let active = true;
    fetchUserOtp(user.viewid)
      .then((value) => active && apply(value))
      .catch((e) => active && toast.error((e as Error).message));
    return () => {
      active = false;
    };
  }, [user.viewid]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    if (policy.required && !policy.totpAllowed && !policy.emailAllowed) {
      toast.error(t('필수로 두려면 인증 수단을 하나 이상 허용하세요.'));
      return;
    }
    if (policy.emailAllowed && !user.uemail) {
      toast.error(t('이 사용자는 메일 주소가 없어 이메일 코드를 쓸 수 없습니다.'));
      return;
    }
    void run(async () => {
      apply(await saveUserOtp(user.viewid, policy));
      toast.success(t('저장했습니다.'));
    });
  };

  const reset = () => void run(async () => {
    if (!await confirmDialog({
      title: t('OTP 초기화'),
      message: t('{0}({1}) 의 인증 앱 등록과 복구 코드를 지울까요?\n다음 로그인에서 인증 앱을 다시 등록해야 합니다.', user.uname, user.uid),
      confirmLabel: t('초기화'),
      destructive: true,
    })) {
      return;
    }
    apply(await resetUserOtp(user.viewid));
    toast.success(t('초기화했습니다.'));
  });

  if (!otp) return null;

  const changed = policy.required !== otp.required || policy.totpAllowed !== otp.totpAllowed || policy.emailAllowed !== otp.emailAllowed;
  const states: [string, string, boolean][] = [
    [t('인증 앱'), otp.appRegistered ? t('등록됨') : t('등록 안 됨'), otp.appRegistered],
    [t('복구 코드'), t('{0}개 남음', otp.recoveryRemain), otp.recoveryRemain > 0],
    ...(otp.locked ? [[t('상태'), t('잠김(코드 5번 실패)'), false] as [string, string, boolean]] : []),
  ];

  return (
    <section aria-label={t('로그인 추가 인증(OTP)')} className="flex flex-col gap-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-sm font-medium">{t('로그인 추가 인증(OTP)')}</h3>
        <Button size="sm" variant="outline" disabled={busy} onClick={reset}>{t('OTP 초기화')}</Button>
        <Button size="sm" disabled={busy || !changed} onClick={save}>{t('저장')}</Button>
      </div>
      {!otp.enabled && (
        <p className="rounded bg-muted px-2 py-1 text-xs text-muted-foreground">
          {t('추가 인증이 꺼져 있습니다(설정 파일의 varsql.login.otp.enabled). 켜기 전까지 아래 설정은 로그인에 쓰이지 않습니다.')}
        </p>
      )}
      <ul className="flex flex-col gap-1.5 text-sm">
        {POLICY_ITEMS.map((item) => (
          <li key={item.name}>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={policy[item.name]}
                disabled={busy}
                onChange={(e) => setPolicy((prev) => ({ ...prev, [item.name]: e.target.checked }))}
              />
              <span>
                {item.label}
                <span className="block text-xs text-muted-foreground">{item.description}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {states.map(([label, value, good]) => (
          <span key={label}>
            <span className="text-muted-foreground">{`${label} : `}</span>
            <span className={cn(good ? 'text-foreground' : 'text-amber-700 dark:text-amber-400')}>{value}</span>
          </span>
        ))}
        {otp.verifiedEmail && (
          <span>
            <span className="text-muted-foreground">{`${t('확인한 메일')} : `}</span>
            {otp.verifiedEmail}
          </span>
        )}
      </p>
    </section>
  );
}
