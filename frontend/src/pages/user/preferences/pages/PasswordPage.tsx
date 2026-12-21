import type { FormEvent } from 'react';
import type { PasswordForm } from '../apis';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/common/components/form/FormField';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { firstError, hasErrors, identical, lengthBetween, minLength, required } from '@/common/utils/validate';
import { ApiError, ResultCode } from '@/http/api-result';
import { changePassword } from '../apis';
import { PageTitle } from '../index';

type Field = keyof PasswordForm;
type Errors = Partial<Record<Field, string>>;

/** 현재 비밀번호가 틀렸을 때 결과 코드(core VarsqlAppCode.COMM_PASSWORD_NOT_VALID) */
export const PASSWORD_NOT_VALID = 50001;

const EMPTY: PasswordForm = { currPw: '', upw: '', confirmUpw: '' };

/** 입력 검사(기존 preferences/password.jsp 규칙) */
export function validatePassword(form: PasswordForm): Errors {
  return {
    currPw: required(form.currPw),
    upw: firstError(required(form.upw), minLength(form.upw, 4), lengthBetween(form.upw, 0, 500)),
    confirmUpw: firstError(required(form.confirmUpw), identical(form.confirmUpw, form.upw)),
  };
}

/** 비밀번호 변경 */
export default function PasswordPage() {
  const [form, setForm] = useState<PasswordForm>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const change = (field: Field, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next = validatePassword(form);
    setErrors(next);
    if (hasErrors(next)) return;
    setSaving(true);
    try {
      await changePassword(form);
      setForm(EMPTY);
      toast.success(t('비밀번호를 변경했습니다.'));
    } catch (e) {
      if (e instanceof ApiError && e.resultCode === PASSWORD_NOT_VALID) {
        setErrors({ currPw: t('현재 비밀번호가 올바르지 않습니다.') });
      } else if (e instanceof ApiError && e.resultCode === ResultCode.DATA_NOT_VALID && typeof e.body?.item === 'string' && e.body.item in EMPTY) {
        setErrors({ [e.body.item as Field]: e.message });
      } else {
        toast.error((e as Error).message);
      }
    } finally {
      setSaving(false);
    }
  };

  const field = (name: Field, label: string, autoComplete: string, hint?: string) => (
    <FormField id={`pw-${name}`} label={label} required error={errors[name]} hint={hint}>
      {(aria) => <Input {...aria} name={name} type="password" autoComplete={autoComplete} value={form[name]} onChange={(e) => change(name, e.target.value)} />}
    </FormField>
  );

  return (
    <section className="max-w-md">
      <PageTitle>{t('비밀번호')}</PageTitle>
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        {field('currPw', t('현재 비밀번호'), 'current-password')}
        {field('upw', t('새 비밀번호'), 'new-password', t('4자 이상 입력하세요.'))}
        {field('confirmUpw', t('새 비밀번호 확인'), 'new-password')}
        <div>
          <Button type="submit" disabled={saving}>{saving ? t('변경 중…') : t('변경')}</Button>
        </div>
      </form>
    </section>
  );
}
