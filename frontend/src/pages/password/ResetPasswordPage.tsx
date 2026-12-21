import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { FormField } from '@/common/components/form/FormField';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { firstError, hasErrors, identical, lengthBetween, minLength, required } from '@/common/utils/validate';
import { AuthLayout, FormAlert } from '@/layouts/AuthLayout';
import { checkResetToken, resetPassword } from './apis';

type Step = 'checking' | 'invalid' | 'form' | 'done';

/** 비밀번호 재설정(메일 링크 /app/reset-password?token=…, 기존 login/resetPassword.jsp) */
export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [step, setStep] = useState<Step>(token ? 'checking' : 'invalid');
  const [upw, setUpw] = useState('');
  const [confirmUpw, setConfirmUpw] = useState('');
  const [errors, setErrors] = useState<{ upw?: string; confirmUpw?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    checkResetToken(token)
      .then((valid) => active && setStep(valid ? 'form' : 'invalid'))
      .catch(() => active && setStep('invalid'));
    return () => {
      active = false;
    };
  }, [token]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const next = {
      upw: firstError(required(upw), minLength(upw, 4), lengthBetween(upw, 0, 200)),
      confirmUpw: firstError(required(confirmUpw), identical(confirmUpw, upw)),
    };
    setErrors(next);
    if (hasErrors(next)) return;

    setSubmitting(true);
    try {
      const result = await resetPassword(token, upw, confirmUpw);
      if (result === 'success') setStep('done');
      else if (result === 'token') setStep('invalid');
      else setErrors({ confirmUpw: t('비밀번호가 같아야 합니다.') });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const loginLink = <Link className="text-primary underline-offset-4 hover:underline" to="/login">{t('로그인 화면으로')}</Link>;

  if (step === 'checking') {
    return <AuthLayout title={t('비밀번호 재설정')}><p className="text-sm text-muted-foreground">{t('확인 중…')}</p></AuthLayout>;
  }

  if (step === 'invalid') {
    return (
      <AuthLayout
        title={t('비밀번호 재설정')}
        footer={(
          <>
            {loginLink}
            <Link className="text-muted-foreground underline-offset-4 hover:underline" to="/lost-password">{t('재설정 메일 다시 받기')}</Link>
          </>
        )}
      >
        <FormAlert type="error">{t('유효하지 않은 토큰입니다. 링크가 만료되었거나 이미 사용되었습니다.')}</FormAlert>
      </AuthLayout>
    );
  }

  if (step === 'done') {
    return (
      <AuthLayout title={t('비밀번호 재설정')} footer={loginLink}>
        <FormAlert type="success">{t('비밀번호를 변경했습니다. 새 비밀번호로 로그인하세요.')}</FormAlert>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('비밀번호 재설정')} description={t('새 비밀번호를 입력하세요.')} footer={loginLink}>
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <FormField id="reset-upw" label={t('새 비밀번호')} required error={errors.upw} hint={t('4자 이상 입력하세요.')}>
          {(aria) => <Input {...aria} name="upw" type="password" autoComplete="new-password" autoFocus value={upw} onChange={(e) => setUpw(e.target.value)} />}
        </FormField>
        <FormField id="reset-confirm-upw" label={t('새 비밀번호 확인')} required error={errors.confirmUpw}>
          {(aria) => <Input {...aria} name="confirmUpw" type="password" autoComplete="new-password" value={confirmUpw} onChange={(e) => setConfirmUpw(e.target.value)} />}
        </FormField>
        {error && <FormAlert type="error">{error}</FormAlert>}
        <Button type="submit" disabled={submitting}>{submitting ? t('변경 중…') : t('비밀번호 변경')}</Button>
      </form>
    </AuthLayout>
  );
}
