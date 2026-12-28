import type { FormEvent } from 'react';
import type { JoinForm } from './apis';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { FormField } from '@/common/components/form/FormField';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { differentFromId, email, firstError, hasErrors, identical, lengthBetween, minLength, required } from '@/common/utils/validate';
import { ApiError, ResultCode } from '@/http/api-result';
import { AuthLayout, FormAlert } from '@/layouts/AuthLayout';
import { isOtpNext, login } from '@/pages/login/apis';
import { homePath, useUserStore } from '@/stores/user';
import { countEmail, countUid, join } from './apis';

type Field = keyof JoinForm;
type Errors = Partial<Record<Field, string>>;

const EMPTY: JoinForm = { uid: '', uname: '', uemail: '', orgNm: '', upw: '', confirmUpw: '' };

/** 입력 검사(기존 join/joinForm.jsp 규칙). 중복 검사는 서버 조회 결과로 따로 한다 */
export function validateJoin(form: JoinForm): Errors {
  return {
    uid: firstError(required(form.uid), lengthBetween(form.uid, 3, 100)),
    uname: firstError(required(form.uname), lengthBetween(form.uname, 2, 100)),
    uemail: firstError(required(form.uemail), lengthBetween(form.uemail, 0, 250), email(form.uemail)),
    orgNm: lengthBetween(form.orgNm ?? '', 0, 250),
    upw: firstError(required(form.upw), differentFromId(form.upw, form.uid), minLength(form.upw, 4), lengthBetween(form.upw, 0, 200)),
    confirmUpw: firstError(required(form.confirmUpw), identical(form.confirmUpw, form.upw)),
  };
}

/** 회원가입(가입하면 GUEST 권한으로 로그인되고 관리자 승인을 기다린다) */
export default function JoinPage() {
  const navigate = useNavigate();
  const setUser = useUserStore((state) => state.setUser);
  const [form, setForm] = useState<JoinForm>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  // 서버 중복 검사 결과(값이 바뀌면 다시 검사)
  const [duplicates, setDuplicates] = useState<{ uid?: string; uemail?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const change = (field: Field, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (field === 'uid' || field === 'uemail') setDuplicates((prev) => ({ ...prev, [field]: undefined }));
  };

  /** 아이디 / 이메일 중복 검사. 형식이 맞을 때만 서버에 묻는다 */
  const checkDuplicate = async (field: 'uid' | 'uemail', value: string): Promise<string | undefined> => {
    const trimmed = value.trim();
    if (validateJoin({ ...form, [field]: trimmed })[field]) return undefined;
    const count = field === 'uid' ? await countUid(trimmed) : await countEmail(trimmed);
    const message = count > 0 ? (field === 'uid' ? t('이미 사용 중인 아이디입니다.') : t('이미 사용 중인 이메일입니다.')) : undefined;
    setDuplicates((prev) => ({ ...prev, [field]: message }));
    return message;
  };

  const blur = (field: Field) => {
    const value = form[field] ?? '';
    if (field === 'uid' || field === 'uemail') {
      const trimmed = value.trim();
      if (trimmed !== value) setForm((prev) => ({ ...prev, [field]: trimmed }));
      if (trimmed) void checkDuplicate(field, trimmed).catch(() => {});
    }
    if (value) setErrors((prev) => ({ ...prev, [field]: validateJoin({ ...form, uid: form.uid.trim(), uemail: form.uemail.trim() })[field] }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const value: JoinForm = { ...form, uid: form.uid.trim(), uname: form.uname.trim(), uemail: form.uemail.trim(), orgNm: form.orgNm?.trim() };
    const next = validateJoin(value);
    setErrors(next);
    if (hasErrors(next)) return;

    setSubmitting(true);
    try {
      const [uidDup, emailDup] = await Promise.all([checkDuplicate('uid', value.uid), checkDuplicate('uemail', value.uemail)]);
      if (uidDup || emailDup) return;

      await join(value);
      // 기존 화면처럼 가입한 계정으로 바로 로그인한다
      const loginUser = await login({ uid: value.uid, password: value.upw });
      // 추가 인증(OTP)을 쓰는 설치면 로그인 화면에서 인증 앱 등록부터 한다
      if (isOtpNext(loginUser)) {
        navigate('/login', { replace: true });
        return;
      }
      setUser(loginUser);
      navigate(homePath(loginUser), { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.resultCode === ResultCode.DUPLICATES) {
        // body.item : 중복된 항목(uid / uemail)
        if (e.body?.item === 'uemail') setDuplicates((prev) => ({ ...prev, uemail: t('이미 사용 중인 이메일입니다.') }));
        else setDuplicates((prev) => ({ ...prev, uid: t('이미 사용 중인 아이디입니다.') }));
      } else if (e instanceof ApiError && e.resultCode === ResultCode.DATA_NOT_VALID && typeof e.body?.item === 'string' && e.body.item in EMPTY) {
        setErrors((prev) => ({ ...prev, [e.body!.item as Field]: e.message }));
      } else {
        setError(e instanceof Error ? e.message : t('가입하지 못했습니다.'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fieldError = (field: Field) => errors[field] ?? (field === 'uid' || field === 'uemail' ? duplicates[field] : undefined);

  return (
    <AuthLayout
      title={t('회원가입')}
      description={t('가입 후 관리자가 승인하면 DB 를 사용할 수 있습니다.')}
      size="md"
      footer={<Link className="text-muted-foreground underline-offset-4 hover:underline" to="/login">{t('로그인 화면으로')}</Link>}
    >
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        <FormField id="join-uid" label={t('아이디')} required error={fieldError('uid')}>
          {(aria) => <Input {...aria} name="uid" autoComplete="username" autoFocus value={form.uid} onChange={(e) => change('uid', e.target.value)} onBlur={() => blur('uid')} />}
        </FormField>
        <FormField id="join-uname" label={t('이름')} required error={fieldError('uname')}>
          {(aria) => <Input {...aria} name="uname" autoComplete="name" value={form.uname} onChange={(e) => change('uname', e.target.value)} onBlur={() => blur('uname')} />}
        </FormField>
        <FormField id="join-uemail" label={t('이메일')} required error={fieldError('uemail')}>
          {(aria) => <Input {...aria} name="uemail" type="email" autoComplete="email" value={form.uemail} onChange={(e) => change('uemail', e.target.value)} onBlur={() => blur('uemail')} />}
        </FormField>
        <FormField id="join-orgnm" label={t('조직')} error={fieldError('orgNm')}>
          {(aria) => <Input {...aria} name="orgNm" autoComplete="organization" value={form.orgNm} onChange={(e) => change('orgNm', e.target.value)} onBlur={() => blur('orgNm')} />}
        </FormField>
        <FormField id="join-upw" label={t('비밀번호')} required error={fieldError('upw')} hint={t('4자 이상, 아이디와 다르게 입력하세요.')}>
          {(aria) => <Input {...aria} name="upw" type="password" autoComplete="new-password" value={form.upw} onChange={(e) => change('upw', e.target.value)} onBlur={() => blur('upw')} />}
        </FormField>
        <FormField id="join-confirm-upw" label={t('비밀번호 확인')} required error={fieldError('confirmUpw')}>
          {(aria) => <Input {...aria} name="confirmUpw" type="password" autoComplete="new-password" value={form.confirmUpw} onChange={(e) => change('confirmUpw', e.target.value)} onBlur={() => blur('confirmUpw')} />}
        </FormField>
        {error && <FormAlert type="error">{error}</FormAlert>}
        <Button type="submit" disabled={submitting}>{submitting ? t('가입 중…') : t('가입')}</Button>
      </form>
    </AuthLayout>
  );
}
