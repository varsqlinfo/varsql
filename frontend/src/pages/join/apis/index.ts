import { getLang } from '@/common/i18n';
import { request, toForm } from '@/http/axios';

export interface JoinForm {
  uid: string;
  uname: string;
  uemail: string;
  orgNm?: string;
  upw: string;
  confirmUpw: string;
}

/** 같은 아이디 수(0 이면 사용 가능) */
export async function countUid(uid: string): Promise<number> {
  const result = await request({ url: '/join/id-check', method: 'get', params: { uid } });
  return Number(result.item ?? 0);
}

/** 같은 이메일 수(0 이면 사용 가능) */
export async function countEmail(uemail: string): Promise<number> {
  const result = await request({ url: '/join/email-check', method: 'get', params: { uemail } });
  return Number(result.item ?? 0);
}

/**
 * 가입(GUEST 권한, 관리자 승인 전). 실패하면 ApiError(DUPLICATES / DATA_NOT_VALID, body.item = 필드명).
 * 가입 화면의 언어를 사용자 언어로 저장한다(없으면 로그인 뒤 영어로 바뀐다).
 */
export async function join(form: JoinForm): Promise<void> {
  await request({ url: '/join', method: 'post', data: toForm({ ...form, lang: getLang() }) });
}
