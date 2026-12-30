import { request, toForm } from '@/http/axios';
import { listRequest } from '@/http/paged';

/*
 * 공통코드 관리(관리자). /api/admin/codes
 * 코드는 여러 단계로 둔다: grpCodeId 가 상위 코드의 codeId 이고 최상위는 ROOT.
 */

type Yn = 'Y' | 'N';

/** 최상위 코드의 상위 코드 ID(서버 CommonCodeEntity.ROOT_ID) */
export const ROOT_CODE_ID = 'ROOT';

/** 예비 컬럼(짧은 값 50자, 중간 값 255자, 긴 값 2000자) */
export const SPARE_FIELDS = [
  { name: 'dataShort1', max: 50 },
  { name: 'dataShort2', max: 50 },
  { name: 'dataShort3', max: 50 },
  { name: 'dataMid1', max: 255 },
  { name: 'dataMid2', max: 255 },
  { name: 'dataMid3', max: 255 },
  { name: 'dataLong1', max: 2000 },
  { name: 'dataLong2', max: 2000 },
  { name: 'dataLong3', max: 2000 },
] as const;

type SpareName = typeof SPARE_FIELDS[number]['name'];

export interface CommonCode extends Partial<Record<SpareName, string | null>> {
  codeId: string;
  /** 상위 코드의 codeId. 최상위는 ROOT */
  grpCodeId: string;
  code: string;
  codeName: string | null;
  /** 코드 식별명(전체에서 하나뿐) */
  codeKey: string;
  sortOrder: number | null;
  codeDesc: string | null;
  useYn: Yn;
  /** 시스템이 등록한 코드(지울 수 없다) */
  systemYn: Yn;
  updDt?: string | null;
}

export interface CommonCodeForm extends Record<SpareName, string> {
  code: string;
  codeName: string;
  codeKey: string;
  codeDesc: string;
  useYn: Yn;
}

export function newCommonCodeForm(): CommonCodeForm {
  return {
    code: '',
    codeName: '',
    codeKey: '',
    codeDesc: '',
    useYn: 'Y',
    ...Object.fromEntries(SPARE_FIELDS.map((field) => [field.name, ''])) as Record<SpareName, string>,
  };
}

export function toCommonCodeForm(item: CommonCode): CommonCodeForm {
  return {
    code: item.code,
    codeName: item.codeName ?? '',
    codeKey: item.codeKey,
    codeDesc: item.codeDesc ?? '',
    useYn: item.useYn === 'N' ? 'N' : 'Y',
    ...Object.fromEntries(SPARE_FIELDS.map((field) => [field.name, item[field.name] ?? ''])) as Record<SpareName, string>,
  };
}

/** 한 상위 코드의 바로 아래 코드(순서 순) */
export function childCodes(codes: CommonCode[], parentId: string): CommonCode[] {
  return codes
    .filter((item) => item.grpCodeId === parentId)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.code.localeCompare(b.code));
}

/** 최상위부터 그 코드까지의 경로(없는 코드면 빈 목록) */
export function codePath(codes: CommonCode[], codeId: string): CommonCode[] {
  const byId = new Map(codes.map((item) => [item.codeId, item]));
  const path: CommonCode[] = [];
  let current = byId.get(codeId);
  while (current && !path.includes(current)) {
    path.unshift(current);
    current = byId.get(current.grpCodeId);
  }
  return path;
}

/** 전체 코드(상위 코드, 순서 순) */
export async function fetchCommonCodes(): Promise<CommonCode[]> {
  return listRequest<CommonCode>('/admin/codes');
}

/** 저장. codeId 가 없으면 parentId 아래에 등록(POST), 있으면 수정(PUT) */
export async function saveCommonCode(form: CommonCodeForm, target: { codeId?: string; parentId: string }): Promise<CommonCode> {
  const url = target.codeId ? `/admin/codes/${encodeURIComponent(target.codeId)}` : '/admin/codes';
  const data = toForm(target.codeId ? { ...form } : { ...form, grpCodeId: target.parentId });
  return (await request({ loading: true, url, method: target.codeId ? 'put' : 'post', data })).item as CommonCode;
}

export async function deleteCommonCode(codeId: string): Promise<void> {
  await request({ loading: true, url: `/admin/codes/${encodeURIComponent(codeId)}`, method: 'delete' });
}

/** 같은 상위 코드 안의 순서 바꾸기. codeIds: 새 순서 */
export async function orderCommonCodes(parentId: string, codeIds: string[]): Promise<void> {
  await request({ loading: true, url: '/admin/codes/order', method: 'post', data: toForm({ grpCodeId: parentId, codeIds: codeIds.join(',') }) });
}
