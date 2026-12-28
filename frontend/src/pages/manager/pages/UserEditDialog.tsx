import type { ManagedUser, UserInfoForm } from '../apis';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { email } from '@/common/utils/validate';
import { ApiError, invalidField, ResultCode } from '@/http/api-result';
import { updateUserInfo } from '../apis';

type Errors = Partial<Record<keyof UserInfoForm, string>>;

/** 서버(UserInfoMgmtRequestDTO)와 같은 규칙 */
export function validateUserInfo(form: UserInfoForm): Errors {
  const errors: Errors = {};
  if (!form.uname.trim()) errors.uname = t('이름을 입력하세요.');
  else if (form.uname.length > 250) errors.uname = t('{0}자 이하로 입력하세요.', 250);
  if (!form.uemail.trim()) errors.uemail = t('이메일을 입력하세요.');
  else if (form.uemail.length > 250) errors.uemail = t('{0}자 이하로 입력하세요.', 250);
  else if (email(form.uemail)) errors.uemail = email(form.uemail);
  if (form.orgNm.length > 250) errors.orgNm = t('{0}자 이하로 입력하세요.', 250);
  if (form.deptNm.length > 250) errors.deptNm = t('{0}자 이하로 입력하세요.', 250);
  if (form.description.length > 2000) errors.description = t('{0}자 이하로 입력하세요.', 2000);
  return errors;
}

function toForm(user: ManagedUser): UserInfoForm {
  return { uname: user.uname ?? '', uemail: user.uemail ?? '', orgNm: user.orgNm ?? '', deptNm: user.deptNm ?? '', description: user.description ?? '' };
}

interface UserEditDialogProps {
  /** 고칠 사용자. null 이면 닫힌 상태 */
  user: ManagedUser | null;
  onClose: () => void;
  /** 저장한 뒤(바뀐 사용자 정보) */
  onSaved: (user: ManagedUser) => void;
}

/** 사용자 정보 수정(이름, 메일, 회사, 부서, 설명). 아이디 · 권한 · 비밀번호 · 승인 / 차단은 여기서 바꾸지 않는다 */
export function UserEditDialog({ user, onClose, onSaved }: UserEditDialogProps) {
  const formRef = useRef<DaraFormHandle>(null);
  const [busy, setBusy] = useState(false);

  const fields = useMemo<FormFieldDef[]>(() => [
    { name: 'uname', label: t('이름'), required: true, rule: { maxLength: 250 } },
    { name: 'uemail', label: t('메일'), required: true, rule: { maxLength: 250 } },
    { name: 'orgNm', label: t('회사'), rule: { maxLength: 250 } },
    { name: 'deptNm', label: t('부서'), rule: { maxLength: 250 } },
    { name: 'description', label: t('설명'), renderType: 'textarea', rule: { maxLength: 2000 } },
  ], []);

  const save = () => {
    if (!user) return;
    const values = formRef.current?.validate<Record<string, unknown>>();
    if (!values) return;
    const text = (name: keyof UserInfoForm) => String(values[name] ?? '');
    const form: UserInfoForm = { uname: text('uname').trim(), uemail: text('uemail').trim(), orgNm: text('orgNm').trim(), deptNm: text('deptNm').trim(), description: text('description') };
    const found = validateUserInfo(form);
    const first = (Object.keys(found) as (keyof Errors)[])[0];
    if (first) {
      formRef.current?.focus(first);
      toast.error(found[first]!);
      return;
    }
    setBusy(true);
    updateUserInfo(user.viewid, form)
      .then((saved) => {
        toast.success(t('저장했습니다.'));
        onSaved(saved);
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.resultCode === ResultCode.DUPLICATES) {
          formRef.current?.focus('uemail');
          toast.error(t('이미 사용 중인 이메일입니다.'));
          return;
        }
        const field = invalidField(e);
        if (field) formRef.current?.focus(field);
        toast.error((e as Error).message || t('입력 값을 확인하세요.'));
      })
      .finally(() => setBusy(false));
  };

  return (
    <Dialog
      open={!!user}
      title={t('사용자 정보 수정')}
      onClose={onClose}
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>{t('취소')}</Button>
          <Button onClick={save} disabled={busy}>{t('저장')}</Button>
        </>
      )}
    >
      {user && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{t('{0} 의 정보를 고칩니다. 아이디와 권한은 바꿀 수 없습니다.', user.uid)}</p>
          <DaraFormView key={user.viewid} ref={formRef} fields={fields} initialValues={{ ...toForm(user) }} onSubmit={save} aria-label={t('사용자 정보 입력')} />
        </div>
      )}
    </Dialog>
  );
}
