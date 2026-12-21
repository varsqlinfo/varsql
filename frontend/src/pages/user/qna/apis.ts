import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { request, toForm } from '@/http/axios';

/** 문의(QnA). 사용자는 /api/user/qna, 승인 대기 사용자는 /api/guest/qna (같은 서비스) */
export type QnaScope = 'user' | 'guest';

export interface Qna {
  qnaid: string;
  title: string;
  question: string;
  answer: string | null;
  answerDt: string | null;
  /** 'Y' 답변 있음, 'N' 없음 */
  answerYn: string;
  regDt: string | null;
}

export interface QnaForm {
  title: string;
  question: string;
}

const base = (scope: QnaScope) => `/${scope}/qna`;

export async function fetchQnaList(scope: QnaScope, query: PageQuery): Promise<PageResult<Qna>> {
  const result = await request({
    url: base(scope),
    method: 'get',
    params: { page: query.page, pageSize: query.pageSize, searchValue: query.searchValue || undefined },
  });
  return { list: (result.list ?? []) as Qna[], pagination: result.pagination };
}

export async function createQna(scope: QnaScope, form: QnaForm): Promise<void> {
  await request({ url: base(scope), method: 'post', data: toForm({ ...form }) });
}

export async function updateQna(scope: QnaScope, qnaid: string, form: QnaForm): Promise<void> {
  await request({ url: `${base(scope)}/${encodeURIComponent(qnaid)}`, method: 'put', data: toForm({ ...form }) });
}

export async function deleteQna(scope: QnaScope, qnaid: string): Promise<void> {
  await request({ url: `${base(scope)}/${encodeURIComponent(qnaid)}`, method: 'delete' });
}
