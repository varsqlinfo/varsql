import type { FormEvent } from 'react';
import type { Profile, ProfileForm } from '../apis';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { FormField } from '@/common/components/form/FormField';
import { LoadingView } from '@/common/components/StatusView';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Select } from '@/common/components/ui/select';
import { Textarea } from '@/common/components/ui/textarea';
import { changeLanguage, LANGUAGES, t } from '@/common/i18n';
import { email, firstError, hasErrors, lengthBetween, required } from '@/common/utils/validate';
import { ApiError, ResultCode } from '@/http/api-result';
import { FormAlert } from '@/layouts/AuthLayout';
import { countOtherEmail, fetchProfile, saveProfile } from '../apis';
import { PageTitle } from '../index';

type Field = keyof ProfileForm;
type Errors = Partial<Record<Field, string>>;

/** 사용자 언어(core LocaleConstants) */
export { LANGUAGES };

const FIELDS: Field[] = ['uname', 'uemail', 'orgNm', 'deptNm', 'mobileNo', 'telNo', 'empNo', 'lang', 'description'];

function toForm(profile: Profile): ProfileForm {
  return Object.fromEntries(FIELDS.map((field) => [field, profile[field] ?? ''])) as ProfileForm;
}

/** 입력 검사(서버 UserModReqeustDTO 길이 제한과 같다) */
export function validateProfile(form: ProfileForm): Errors {
  const max = (value: string | null, size: number) => lengthBetween(value ?? '', 0, size);
  return {
    uname: firstError(required(form.uname), max(form.uname, 250)),
    uemail: firstError(required(form.uemail), max(form.uemail, 250), email(form.uemail)),
    orgNm: max(form.orgNm, 250),
    deptNm: max(form.deptNm, 250),
    mobileNo: max(form.mobileNo, 20),
    telNo: max(form.telNo, 20),
    empNo: max(form.empNo, 20),
    description: max(form.description, 2000),
  };
}

/** 일반 설정: 사용자 정보(기존 preferences/general.jsp) */
export default function GeneralPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 이메일 중복 검사 결과(값이 바뀌면 다시 검사)
  const [emailDuplicate, setEmailDuplicate] = useState<string | undefined>();

  useEffect(() => {
    fetchProfile()
      .then((item) => {
        setProfile(item);
        setForm(toForm(item));
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  if (loadError) return <FormAlert type="error">{loadError}</FormAlert>;
  if (!profile || !form) return <LoadingView className="py-16" />;

  const change = (field: Field, value: string) => {
    setForm((prev) => (prev ? { ...prev, [field]: value } : prev));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (field === 'uemail') setEmailDuplicate(undefined);
  };

  /** 이메일 검사 : 형식이 맞고 지금 내 이메일과 다를 때만 다른 사용자가 쓰는지 서버에 묻는다 */
  const checkEmail = async (value: string): Promise<string | undefined> => {
    const trimmed = value.trim();
    if (validateProfile({ ...form, uemail: trimmed }).uemail || trimmed === profile.uemail) return undefined;
    const message = await countOtherEmail(trimmed) > 0 ? t('이미 사용 중인 이메일입니다.') : undefined;
    setEmailDuplicate(message);
    return message;
  };

  const blurEmail = () => {
    const trimmed = form.uemail.trim();
    if (trimmed !== form.uemail) setForm((prev) => (prev ? { ...prev, uemail: trimmed } : prev));
    setErrors((prev) => ({ ...prev, uemail: validateProfile({ ...form, uemail: trimmed }).uemail }));
    void checkEmail(trimmed).catch(() => {});
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const value: ProfileForm = { ...form, uname: form.uname.trim(), uemail: form.uemail.trim() };
    const next = validateProfile(value);
    setErrors(next);
    if (hasErrors(next)) return;
    setSaving(true);
    try {
      if (await checkEmail(value.uemail)) return;
      await saveProfile(value);
      setProfile({ ...profile, ...value });
      setForm(value);
      toast.success(t('저장했습니다.'));
      // 언어를 바꿨으면 그 언어로 다시 읽는다(기존과 같음)
      changeLanguage(value.lang);
    } catch (e) {
      if (e instanceof ApiError && e.resultCode === ResultCode.DUPLICATES && e.body?.item === 'uemail') {
        setEmailDuplicate(t('이미 사용 중인 이메일입니다.'));
      } else if (e instanceof ApiError && e.resultCode === ResultCode.DATA_NOT_VALID && typeof e.body?.item === 'string' && FIELDS.includes(e.body.item as Field)) {
        setErrors({ [e.body.item as Field]: e.message });
      } else {
        toast.error((e as Error).message);
      }
    } finally {
      setSaving(false);
    }
  };

  const text = (field: Exclude<Field, 'lang' | 'description' | 'uemail'>, label: string, options: { required?: boolean; autoComplete?: string } = {}) => (
    <FormField id={`pref-${field}`} label={label} required={options.required} error={errors[field]}>
      {(aria) => <Input {...aria} name={field} autoComplete={options.autoComplete} value={form[field] ?? ''} onChange={(e) => change(field, e.target.value)} />}
    </FormField>
  );

  return (
    <section className="max-w-2xl">
      <PageTitle description={t('아이디는 바꿀 수 없습니다. 이메일은 다른 사용자가 쓰지 않는 주소로 바꿀 수 있습니다.')}>{t('일반')}</PageTitle>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={onSubmit} noValidate>
        <FormField id="pref-uid" label={t('아이디')}>
          {(aria) => <Input {...aria} value={profile.uid} readOnly disabled />}
        </FormField>
        <FormField id="pref-uemail" label={t('이메일')} required error={errors.uemail ?? emailDuplicate}>
          {(aria) => <Input {...aria} name="uemail" type="email" autoComplete="email" value={form.uemail} onChange={(e) => change('uemail', e.target.value)} onBlur={blurEmail} />}
        </FormField>
        {text('uname', t('이름'), { required: true, autoComplete: 'name' })}
        {text('orgNm', t('조직'), { autoComplete: 'organization' })}
        {text('deptNm', t('부서'))}
        {text('empNo', t('사번'))}
        {text('mobileNo', t('휴대폰'), { autoComplete: 'tel' })}
        {text('telNo', t('전화번호'))}
        <FormField id="pref-lang" label={t('언어')}>
          {(aria) => (
            <Select {...aria} name="lang" value={form.lang ?? ''} onChange={(e) => change('lang', e.target.value)}>
              <option value="">{t('선택하세요')}</option>
              {LANGUAGES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          )}
        </FormField>
        <FormField id="pref-description" label={t('설명')} error={errors.description} className="sm:col-span-2">
          {(aria) => <Textarea {...aria} name="description" rows={4} value={form.description ?? ''} onChange={(e) => change('description', e.target.value)} />}
        </FormField>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={saving}>{saving ? t('저장 중…') : t('저장')}</Button>
        </div>
      </form>
    </section>
  );
}
