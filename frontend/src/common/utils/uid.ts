import { uuid } from '@daracl/core/utils';

/** 요청 식별자(SQL 실행 취소 등에 쓰는 requid$$). '-' 없는 32 자 — @daracl/core 의 uuid 를 쓴다 */
export function createUid(): string {
  return uuid();
}
