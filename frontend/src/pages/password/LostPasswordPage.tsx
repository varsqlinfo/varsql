import type { FormEvent } from 'react';
import type { PasswordResetMode } from './apis';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { FormField } from '@/common/components/form/FormField';
import { LoadingView } from '@/common/components/StatusView';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { email, firstError, hasErrors, lengthBetween, required } from '@/common/utils/validate';
import { ApiError, ResultCode } from '@/http/api-result';
import { AuthLayout, FormAlert } from '@/layouts/AuthLayout';
import { fetchResetMode, sendResetMail } from './apis';

/** 비밀번호 찾기: 아이디와 이메일이 맞으면 재설정 링크를 메일로 보낸다(기존 login/lostPassword.jsp) */
export default function LostPasswordPage() {
  const [mode, setMode] = useState<PasswordResetMode | null>(null);
  const [uid, setUid] = useState('');
  const [uemail, setUemail] = useState('');
  const [errors, setErrors] = useState<{ uid?: string; uemail?: string }>({});
  const [result, setResult] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetchResetMode()
      .then((value) => active && setMode(value))
      .catch(() => active && setMode('MANAGER'));
    return () => {
      active = false;
    };
  }, []);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setResult(null);
    const next = {
      uid: firstError(required(uid), lengthBetween(uid, 3, 100)),
      uemail: firstError(required(uemail), lengthBetween(uemail, 0, 250), email(uemail)),
    };
    setErrors(next);
    if (hasErrors(next)) return;

    setSubmitting(true);
    try {
      await sendResetMail(uid.trim(), uemail.trim());
      setResult({ type: 'success', message: t('메일을 발송하였습니다. 메일의 링크로 비밀번호를 다시 설정하세요.') });
    } catch (e) {
      const notFound = e instanceof ApiError && e.resultCode === ResultCode.NOT_FOUND;
      setResult({ type: 'error', message: notFound ? t('메일 발송에 실패했습니다. 아이디와 이메일을 확인하세요.') : (e as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const footer = <Link className="text-muted-foreground underline-offset-4 hover:underline" to="/login">{t('로그인 화면으로')}</Link>;

  if (mode === null) {
    return <AuthLayout title={t('비밀번호 찾기')} footer={footer}><LoadingView compact className="py-6" /></AuthLayout>;
  }

  if (mode !== 'EMAIL') {
    return (
      <AuthLayout title={t('비밀번호 찾기')} footer={footer}>
        <FormAlert type="info">{t('관리자에게 비밀번호 초기화를 요청하세요.')}</FormAlert>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('비밀번호 찾기')} description={t('가입한 아이디와 이메일을 입력하세요.')} footer={footer}>
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <FormField id="lost-uid" label={t('아이디')} required error={errors.uid}>
          {(aria) => <Input {...aria} name="uid" autoComplete="username" autoFocus value={uid} onChange={(e) => setUid(e.target.value)} />}
        </FormField>
        <FormField id="lost-uemail" label={t('이메일')} required error={errors.uemail}>
          {(aria) => <Input {...aria} name="uemail" type="email" autoComplete="email" value={uemail} onChange={(e) => setUemail(e.target.value)} />}
        </FormField>
        {result && <FormAlert type={result.type}>{result.message}</FormAlert>}
        <Button type="submit" disabled={submitting}>{submitting ? t('보내는 중…') : t('재설정 메일 보내기')}</Button>
      </form>
    </AuthLayout>
  );
}
