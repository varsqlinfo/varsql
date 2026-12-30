import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { request } from '@/http/axios';
import { listRequest, pageParams, pageRequest } from '@/http/paged';

/*
 * DB 게시판(기존 app/board). 같은 서비스를 두 경로로 쓴다.
 * 매니저: /api/manager/boards/{vconnid}/articles, 작업 화면: /api/databases/{conuid}/board/articles
 */

export interface BoardFile {
  fileId: number;
  fileName: string;
  fileSize: number;
  displaySize: string | null;
}

export interface Article {
  articleId: number;
  title: string;
  contents: string | null;
  commentCnt: number;
  authorName: string | null;
  /** 'Y' 공지 */
  noticeYn: string;
  /** 카테고리(공통코드 articleCatg 의 하위 코드 codeId). 없으면 null */
  articleCatg?: string | null;
  /** 고치거나 지울 수 있는지(상세 응답) */
  modifyAuth: boolean;
  regDt: string | null;
  fileList: BoardFile[];
}

export interface BoardComment {
  commentId: number;
  parentCommentId: number;
  contents: string | null;
  authorName: string | null;
  delYn: boolean;
  modifyAuth?: boolean;
  isModifyAuth?: boolean;
  indent: number;
  regDt: string | null;
  fileList: BoardFile[];
}

export interface ArticleForm {
  articleId?: number;
  title: string;
  contents: string;
  noticeYn: 'Y' | 'N';
  /** 카테고리 codeId. 없거나 빈 값이면 카테고리 없음 */
  articleCatg?: string;
}

/** 글 카테고리 : 공통코드(codeKey articleCatg)의 사용 중인 하위 코드 */
export interface ArticleCategory {
  codeId: string;
  code: string;
  codeName: string | null;
}

/** 카테고리 표시 이름(코드명이 없으면 코드) */
export function categoryLabel(categories: ArticleCategory[], codeId: string | null | undefined): string {
  if (!codeId) return '';
  const category = categories.find((item) => item.codeId === codeId);
  return category ? category.codeName || category.code : '';
}

export class BoardApi {
  /** 예: /manager/boards/00001/articles */
  constructor(readonly base: string, readonly boardCode: string) {}

  /** articleCatg : 이 카테고리의 글만(비우면 전체) */
  list(query: PageQuery, articleCatg = ''): Promise<PageResult<Article>> {
    return pageRequest<Article>(this.base, pageParams(query, { articleCatg: articleCatg || undefined }));
  }

  /** 고를 수 있는 카테고리 */
  categories(): Promise<ArticleCategory[]> {
    return listRequest<ArticleCategory>(`${this.base}/categories`);
  }

  async detail(articleId: number): Promise<Article> {
    return (await request({ url: `${this.base}/${articleId}`, method: 'get' })).item as Article;
  }

  /** 저장(새 글이면 articleId 없이). 첨부는 multipart `file`, 뺄 첨부는 removeFileIds */
  async save(form: ArticleForm, files: File[], removeFileIds: number[]): Promise<void> {
    const data = new FormData();
    data.append('boardCode', this.boardCode);
    data.append('title', form.title);
    data.append('contents', form.contents);
    data.append('noticeYn', form.noticeYn);
    data.append('articleCatg', form.articleCatg ?? '');
    if (removeFileIds.length > 0) data.append('removeFileIds', removeFileIds.join(','));
    files.forEach((file) => data.append('file', file));
    await request({ url: form.articleId ? `${this.base}/${form.articleId}` : this.base, method: 'post', data });
  }

  async remove(articleId: number): Promise<void> {
    await request({ url: `${this.base}/${articleId}`, method: 'delete' });
  }

  comments(articleId: number): Promise<BoardComment[]> {
    return listRequest<BoardComment>(`${this.base}/${articleId}/comments`);
  }

  /** 댓글 쓰기 / 고치기(commentId) / 답글(parentCommentId) */
  async saveComment(articleId: number, contents: string, options: { commentId?: number; parentCommentId?: number } = {}): Promise<void> {
    const data = new FormData();
    data.append('boardCode', this.boardCode);
    data.append('articleId', String(articleId));
    data.append('contents', contents);
    if (options.commentId) data.append('commentId', String(options.commentId));
    if (options.parentCommentId) data.append('parentCommentId', String(options.parentCommentId));
    await request({ url: `${this.base}/${articleId}/comments`, method: 'post', data });
  }

  async removeComment(articleId: number, commentId: number): Promise<void> {
    await request({ url: `${this.base}/${articleId}/comments/${commentId}`, method: 'delete' });
  }

  /** 첨부 내려받기 주소(context path 포함 /api 아래) */
  fileUrl(articleId: number, fileId: number): string {
    return `${this.base}/${articleId}/files/${fileId}`;
  }
}
