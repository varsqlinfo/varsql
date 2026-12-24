import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Label } from '@/common/components/ui/label';
import { changeLanguage, getLang, LANGUAGES, t } from '@/common/i18n';
import { ApiError } from '@/http/api-result';
import { AuthLayout, FormAlert } from '@/layouts/AuthLayout';
import { fetchResetMode } from '@/pages/password/apis';
import { afterLoginPath, useUserStore } from '@/stores/user';
import { login, logout } from './apis';
import { clearLoginLost, isLoginLost, markLoginSuccess } from './login-lost';

/** 로그인 화면(기존 login/loginForm.jsp) */
export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setUser = useUserStore((state) => state.setUser);
  const [uid, setUid] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // 메일 재설정 방식일 때만 "비밀번호 찾기"를 보인다(기존 varsqlfn:isPasswordResetModeEmail)
  const [emailReset, setEmailReset] = useState(false);
  // 로그인 직후 로그인이 풀렸을 때(같은 주소의 다른 포트 VarSQL 이 쿠키를 덮어쓴 경우 등) 캐시 정리를 안내한다
  const [loginLost] = useState(isLoginLost);
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    let active = true;
    fetchResetMode()
      .then((mode) => active && setEmailReset(mode === 'EMAIL'))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  /** 캐시 정리: 로그아웃으로 세션 · 로그인 유지 쿠키를 지우고 로그인 화면을 다시 연다 */
  const onClearCache = async () => {
    setClearing(true);
    clearLoginLost();
    try {
      await logout();
    } catch {
      // 로그인돼 있지 않아도 서버는 쿠키를 지운다
    }
    window.location.reload();
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!uid.trim() || !password) {
      setError(t('아이디와 비밀번호를 입력하세요.'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const loginUser = await login({ uid: uid.trim(), password, rememberMe });
      markLoginSuccess();
      const next = afterLoginPath(loginUser, location.state);
      // 사용자 설정 언어가 다르면 그 언어로 다음 화면을 연다
      if (changeLanguage(loginUser.locale, { href: `${import.meta.env.BASE_URL.replace(/\/+$/, '')}${next}` })) return;
      setUser(loginUser);
      navigate(next, { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.isSetupRequired) {
        navigate('/setup', { replace: true });
        return;
      }
      setError(e instanceof ApiError ? e.message : t('로그인하지 못했습니다.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="VarSQL"
      description={t('계정으로 로그인하세요.')}
      footer={(
        <>
          <Link className="text-primary underline-offset-4 hover:underline" to="/join">{t('회원가입')}</Link>
          {emailReset && <Link className="text-muted-foreground underline-offset-4 hover:underline" to="/lost-password">{t('비밀번호를 잊으셨나요?')}</Link>}
        </>
      )}
    >
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="login-uid">{t('아이디')}</Label>
            <select
              aria-label={t('언어 선택')}
              data-testid="login-lang"
              className="h-7 rounded-md border border-input bg-background px-1.5 text-xs"
              value={getLang()}
              onChange={(e) => changeLanguage(e.target.value)}
            >
              {LANGUAGES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </div>
          <Input id="login-uid" name="uid" autoComplete="username" autoFocus value={uid} onChange={(e) => setUid(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="login-password">{t('비밀번호')}</Label>
          <Input id="login-password" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
          {t('로그인 상태 유지')}
        </label>
        {error && <FormAlert type="error">{error}</FormAlert>}
        {loginLost && (
          <FormAlert type="info">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span>{t('로그인이 안되나요? 캐시 정리 후 시도해주세요.')}</span>
              <Button type="button" size="sm" variant="outline" disabled={clearing} onClick={() => void onClearCache()}>{t('캐시 정리')}</Button>
            </span>
          </FormAlert>
        )}
        <Button type="submit" disabled={submitting}>{submitting ? t('로그인 중…') : t('로그인')}</Button>
      </form>
    </AuthLayout>
  );
}
