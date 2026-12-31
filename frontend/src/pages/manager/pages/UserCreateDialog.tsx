import type { FormEvent } from 'react';
import type { ManagedUser, UserCreateForm } from '../apis';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/common/components/form/FormField';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Input } from '@/common/components/ui/input';
import { Textarea } from '@/common/components/ui/textarea';
import { t } from '@/common/i18n';
import { differentFromId, email, firstError, hasErrors, identical, lengthBetween, minLength, required } from '@/common/utils/validate';
import { ApiError, ResultCode } from '@/http/api-result';
import { createUser } from '../apis';

type Field = keyof UserCreateForm;
type Errors = Partial<Record<Field, string>>;

const EMPTY: UserCreateForm = { uid: '', uname: '', uemail: '', upw: '', confirmUpw: '', orgNm: '', deptNm: '', description: '' };

/** 입력 검사(회원가입과 같은 규칙) */
export function validateUserCreate(form: UserCreateForm): Errors {
  return {
    uid: firstError(required(form.uid), lengthBetween(form.uid, 3, 100)),
    uname: firstError(required(form.uname), lengthBetween(form.uname, 2, 100)),
    uemail: firstError(required(form.uemail), lengthBetween(form.uemail, 0, 250), email(form.uemail)),
    upw: firstError(required(form.upw), differentFromId(form.upw, form.uid), minLength(form.upw, 4), lengthBetween(form.upw, 0, 200)),
    confirmUpw: firstError(required(form.confirmUpw), identical(form.confirmUpw, form.upw)),
    orgNm: lengthBetween(form.orgNm, 0, 250),
    deptNm: lengthBetween(form.deptNm, 0, 250),
    description: lengthBetween(form.description, 0, 2000),
  };
}

interface UserCreateDialogProps {
  open: boolean;
  onClose: () => void;
  /** 등록한 뒤(만든 사용자) */
  onCreated: (user: ManagedUser) => void;
}

/** 사용자 등록. 가입과 달리 바로 승인된 USER 로 만든다 */
export function UserCreateDialog({ open, onClose, onCreated }: UserCreateDialogProps) {
  const [form, setForm] = useState<UserCreateForm>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  // 열 때마다 빈 값에서 시작한다
  useEffect(() => {
    if (!open) return;
    setForm(EMPTY);
    setErrors({});
  }, [open]);

  const change = (field: Field, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const value: UserCreateForm = { ...form, uid: form.uid.trim(), uname: form.uname.trim(), uemail: form.uemail.trim(), orgNm: form.orgNm.trim(), deptNm: form.deptNm.trim() };
    const next = validateUserCreate(value);
    setErrors(next);
    if (hasErrors(next)) return;
    setBusy(true);
    try {
      const user = await createUser(value);
      toast.success(t('사용자를 등록했습니다.'));
      onCreated(user);
    } catch (e) {
      const item = e instanceof ApiError && typeof e.body?.item === 'string' && e.body.item in EMPTY ? e.body.item as Field : undefined;
      if (e instanceof ApiError && e.resultCode === ResultCode.DUPLICATES) {
        // body.item : 중복된 항목(uid / uemail)
        if (item === 'uemail') setErrors({ uemail: t('이미 사용 중인 이메일입니다.') });
        else setErrors({ uid: t('이미 사용 중인 아이디입니다.') });
      } else if (e instanceof ApiError && e.resultCode === ResultCode.DATA_NOT_VALID && item) {
        setErrors({ [item]: e.message });
      } else {
        toast.error(e instanceof Error ? e.message : t('등록하지 못했습니다.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const text = (field: Exclude<Field, 'description'>, label: string, options: { required?: boolean; type?: string; autoComplete?: string; hint?: string } = {}) => (
    <FormField id={`user-create-${field}`} label={label} required={options.required} error={errors[field]} hint={options.hint}>
      {(aria) => <Input {...aria} name={field} type={options.type} autoComplete={options.autoComplete ?? 'off'} value={form[field]} onChange={(e) => change(field, e.target.value)} />}
    </FormField>
  );

  return (
    <Dialog
      open={open}
      title={t('사용자 등록')}
      onClose={onClose}
      initialFocusId="user-create-uid"
      footer={(
        <>
          <Button type="submit" form="user-create-form" disabled={busy}>{busy ? t('등록 중…') : t('등록')}</Button>
          <Button variant="outline" onClick={onClose} disabled={busy}>{t('취소')}</Button>
        </>
      )}
    >
      <form id="user-create-form" className="grid gap-3 sm:grid-cols-2" onSubmit={onSubmit} noValidate aria-label={t('사용자 등록 입력')}>
        <p className="text-sm text-muted-foreground sm:col-span-2">{t('등록한 사용자는 승인된 USER 권한으로 바로 로그인할 수 있습니다. 비밀번호는 사용자에게 따로 알려 주세요.')}</p>
        {text('uid', t('아이디'), { required: true })}
        {text('uname', t('이름'), { required: true })}
        <div className="sm:col-span-2">{text('uemail', t('이메일'), { required: true, type: 'email' })}</div>
        {text('upw', t('비밀번호'), { required: true, type: 'password', autoComplete: 'new-password', hint: t('4자 이상, 아이디와 다르게 입력하세요.') })}
        {text('confirmUpw', t('비밀번호 확인'), { required: true, type: 'password', autoComplete: 'new-password' })}
        {text('orgNm', t('회사'))}
        {text('deptNm', t('부서'))}
        <FormField id="user-create-description" label={t('설명')} error={errors.description} className="sm:col-span-2">
          {(aria) => <Textarea {...aria} name="description" rows={3} value={form.description} onChange={(e) => change('description', e.target.value)} />}
        </FormField>
      </form>
    </Dialog>
  );
}
