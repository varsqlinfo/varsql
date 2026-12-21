import { t } from '@/common/i18n';
/**
 * 입력 검사 규칙. 기존 JSP 화면(bootstrapValidator / Daracl.form)의 규칙을 옮겼다.
 * 각 함수는 오류 문구를 돌려주고, 문제가 없으면 undefined.
 */

/** 화면 검사용 이메일 형식(서버는 jakarta @Email 로 다시 검사한다) */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function required(value: string | null | undefined): string | undefined {
  return value == null || value.trim() === '' ? t('필수 입력사항입니다.') : undefined;
}

export function lengthBetween(value: string, min: number, max: number): string | undefined {
  const len = value.trim().length;
  if (len < min || len > max) return t('{0}~{1}자로 입력하세요.', min, max);
  return undefined;
}

export function minLength(value: string, min: number): string | undefined {
  return value.length < min ? t('{0}자 이상 입력하세요.', min) : undefined;
}

export function email(value: string): string | undefined {
  return EMAIL_PATTERN.test(value.trim()) ? undefined : t('이메일이 유효하지 않습니다.');
}

export function identical(value: string, other: string): string | undefined {
  return value === other ? undefined : t('비밀번호가 같아야 합니다.');
}

export function differentFromId(password: string, id: string): string | undefined {
  return password !== '' && password === id.trim() ? t('아이디와 달라야 합니다.') : undefined;
}

/** 숫자와 문자를 함께 쓴 값(기존 설치 화면 regexpType 'number-char') */
export function numberAndChar(value: string): string | undefined {
  return /\d/.test(value) && /\D/.test(value) ? undefined : t('숫자와 문자를 함께 입력하세요.');
}

/** 앞에서부터 처음 나온 오류 */
export function firstError(...results: Array<string | undefined>): string | undefined {
  return results.find((result) => result != null);
}

/** 오류 맵에 값이 하나라도 있는지 */
export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some((value) => value != null);
}
