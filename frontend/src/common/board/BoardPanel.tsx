import type { Article, ArticleCategory, ArticleForm, BoardApi, BoardComment, BoardFile } from './apis';
import { ArrowLeft, Download, ExternalLink, FileUp, Pencil, Plus, Reply, Save, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { LazyRichEditor } from '@/common/components/editor/LazyRichEditor';
import { SelectField, TextField, YnCheckbox } from '@/common/components/form/fields';
import { Paginator } from '@/common/components/Paginator';
import { SearchForm } from '@/common/components/SearchForm';
import { Button } from '@/common/components/ui/button';
import { Select } from '@/common/components/ui/select';
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from '@/common/components/ui/table';
import { usePagedList } from '@/common/hooks/usePagedList';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { attachCodeCopyButtons } from '@/common/utils/codeCopy';
import { getContextUrl } from '@/common/utils/context-path';
import { formatFileSize } from '@/common/utils/format';
import { FormAlert } from '@/layouts/AuthLayout';
import { categoryLabel } from './apis';
import { hasPendingImage, isBlankContent, renderBoardContent, toEditorHtml } from './content';

/** 글 한 건에 올릴 수 있는 첨부 수 */
export const MAX_BOARD_FILES = 5;

/** 글쓰기에 미리 채울 내용(SQL 편집기의 [게시판에 추가]). id 가 바뀌면 새 요청이다 */
export interface ArticleDraft {
  id: number;
  title: string;
  contents: string;
}

type View = { mode: 'list' } | { mode: 'detail'; articleId: number } | { mode: 'write'; article: Article | null; draft?: ArticleDraft };

/** 글 / 댓글 내용(HugeRTE HTML 은 허용 태그만, 이전 markdown 글은 변환해서 보여 준다) */
function BoardContent({ value, className }: { value: string | null; className?: string }) {
  const html = useMemo(() => renderBoardContent(value), [value]);
  const ref = useRef<HTMLDivElement>(null);
  // 코드 블록에 복사 버튼(마우스를 올리면 보인다)
  useEffect(() => (ref.current ? attachCodeCopyButtons(ref.current) : undefined), [html]);
  return <div ref={ref} className={cn('board-content text-sm leading-relaxed break-words', className)} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** 고를 수 있는 카테고리(공통코드 articleCatg 의 하위 코드). 읽지 못하면 빈 목록 — 카테고리 없이 게시판을 쓴다 */
function useArticleCategories(api: BoardApi): ArticleCategory[] {
  const [categories, setCategories] = useState<ArticleCategory[]>([]);
  useEffect(() => {
    let alive = true;
    api.categories().then((items) => alive && setCategories(items), () => alive && setCategories([]));
    return () => {
      alive = false;
    };
  }, [api]);
  return categories;
}

/** 글 제목 앞의 카테고리 표시 */
function CategoryBadge({ label, className }: { label: string; className?: string }) {
  if (!label) return null;
  return <span data-testid="article-category" className={cn('shrink-0 rounded border px-1.5 text-[11px] text-muted-foreground', className)}>{label}</span>;
}

function FileLinks({ api, articleId, files }: { api: BoardApi; articleId: number; files: BoardFile[] }) {
  if (files.length === 0) return null;
  return (
    <ul aria-label={t('첨부 파일')} className="flex flex-wrap gap-2">
      {files.map((file) => (
        <li key={file.fileId}>
          <a className="inline-flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-accent" href={getContextUrl(`/api${api.fileUrl(articleId, file.fileId)}`)}>
            <Download className="size-3.5" />
            {file.fileName}
            <span className="text-muted-foreground">{file.displaySize ?? formatFileSize(file.fileSize)}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** 새창보기 버튼(기존 boardList.jsp / boardDetail.jsp 의 새창보기 링크) */
function NewWindowButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="outline" onClick={onClick}>
      <ExternalLink />
      {t('새창보기')}
    </Button>
  );
}

/**
 * DB 게시판(목록 / 읽기 / 쓰기 / 댓글). 매니저 게시판 관리와 SQL 작업 화면 게시판이 같이 쓴다.
 * onNewWindow 가 있으면 목록 / 읽기에 [새창보기] 를 둔다(읽기면 글 번호를 넘긴다). initialArticleId 면 그 글을 먼저 연다.
 * draft 가 오면 그 내용을 채운 글쓰기 화면을 열고 onDraftTaken 으로 받았다고 알린다.
 */
export function BoardPanel({ api, title, onNewWindow, initialArticleId, draft, onDraftTaken }: {
  api: BoardApi;
  title?: string;
  onNewWindow?: (articleId?: number) => void;
  initialArticleId?: number;
  draft?: ArticleDraft | null;
  onDraftTaken?: () => void;
}) {
  const [view, setView] = useState<View>(initialArticleId ? { mode: 'detail', articleId: initialArticleId } : { mode: 'list' });
  const categories = useArticleCategories(api);
  const [category, setCategory] = useState('');
  const list = usePagedList((query) => api.list(query, category), [api.base, category]);
  const draftTakenRef = useRef(onDraftTaken);
  draftTakenRef.current = onDraftTaken;

  useEffect(() => {
    if (!draft) return;
    setView({ mode: 'write', article: null, draft });
    draftTakenRef.current?.();
  }, [draft]);

  if (view.mode === 'detail') {
    return (
      <ArticleDetail
        api={api}
        articleId={view.articleId}
        onBack={() => {
          setView({ mode: 'list' });
          list.reload();
        }}
        onEdit={(article) => setView({ mode: 'write', article })}
        onNewWindow={onNewWindow && (() => onNewWindow(view.articleId))}
      />
    );
  }
  if (view.mode === 'write') {
    return (
      <ArticleWrite
        key={view.draft?.id ?? 'write'}
        api={api}
        article={view.article}
        draft={view.draft}
        onCancel={() => setView(view.article ? { mode: 'detail', articleId: view.article.articleId } : { mode: 'list' })}
        onSaved={() => {
          list.reload();
          setView(view.article ? { mode: 'detail', articleId: view.article.articleId } : { mode: 'list' });
        }}
      />
    );
  }

  return (
    <section aria-label={title ?? t('게시판')} className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {categories.length > 0 && (
          <Select aria-label={t('카테고리')} className="w-32" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t('전체 카테고리')}</option>
            {categories.map((item) => <option key={item.codeId} value={item.codeId}>{item.codeName || item.code}</option>)}
          </Select>
        )}
        <SearchForm className="flex-1" label={t('글 검색')} placeholder={t('제목 / 내용')} value={list.keyword} onChange={list.setKeyword} onSearch={list.search} />
        <Button size="sm" onClick={() => setView({ mode: 'write', article: null })}>
          <Plus />
          {t('글쓰기')}
        </Button>
        {onNewWindow && <NewWindowButton onClick={() => onNewWindow()} />}
      </div>
      {list.error && <FormAlert type="error">{list.error}</FormAlert>}
      <Table aria-label={t('글 목록')} aria-busy={list.loading} className="rounded-md border">
        <TableHeader>
          <TableRow>
            <TableHead>{t('제목')}</TableHead>
            <TableHead>{t('작성자')}</TableHead>
            <TableHead>{t('작성일')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.items.map((item) => (
            <TableRow key={item.articleId}>
              <TableCell className="max-w-md">
                <button type="button" className="flex max-w-full items-center gap-1.5 text-left hover:underline" onClick={() => setView({ mode: 'detail', articleId: item.articleId })}>
                  {item.noticeYn === 'Y' && <span className="shrink-0 rounded bg-primary px-1.5 text-[11px] text-primary-foreground">{t('공지')}</span>}
                  <CategoryBadge label={categoryLabel(categories, item.articleCatg)} />
                  <span className="truncate">{item.title}</span>
                  {item.commentCnt > 0 && <span className="shrink-0 text-xs text-muted-foreground">{`[${item.commentCnt}]`}</span>}
                </button>
              </TableCell>
              <TableCell className="text-xs">{item.authorName}</TableCell>
              <TableCell className="text-xs whitespace-nowrap">{item.regDt}</TableCell>
            </TableRow>
          ))}
          {!list.loading && list.items.length === 0 && <TableEmpty colSpan={3}>{t('글이 없습니다.')}</TableEmpty>}
        </TableBody>
      </Table>
      <Paginator pagination={list.pagination} onChange={list.goPage} />
    </section>
  );
}

/**
 * 글 읽기(본문, 첨부, 댓글).
 * onBack 이 있으면 [목록] 버튼을 둔다(목록과 상세를 바꿔 보는 화면). 지운 뒤에는 onDeleted(없으면 onBack).
 * onChanged: 댓글을 쓰거나 지워 목록의 댓글 수가 바뀔 때.
 */
export function ArticleDetail({ api, articleId, onBack, onEdit, onDeleted, onChanged, onNewWindow }: {
  api: BoardApi;
  articleId: number;
  onBack?: () => void;
  /** 이 글을 새 창으로(기존 boardDetail.jsp 의 새창보기) */
  onNewWindow?: () => void;
  onEdit: (article: Article) => void;
  onDeleted?: () => void;
  onChanged?: () => void;
}) {
  const categories = useArticleCategories(api);
  const [article, setArticle] = useState<Article | null>(null);
  const [comments, setComments] = useState<BoardComment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [reply, setReply] = useState<{ parent: BoardComment; text: string } | null>(null);
  const [editing, setEditing] = useState<{ comment: BoardComment; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadComments = async () => {
    setComments(await api.comments(articleId));
    onChanged?.();
  };

  useEffect(() => {
    setError(null);
    api.detail(articleId).then(setArticle).catch((e: Error) => setError(e.message));
    api.comments(articleId).then(setComments).catch(() => setComments([]));
  }, [api, articleId]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => void run(async () => {
    if (!article || !await confirmDialog({ title: t('글 삭제'), message: t('\'{0}\' 을 삭제할까요?\n댓글과 첨부도 함께 지워집니다.', article.title), confirmLabel: t('삭제'), destructive: true })) return;
    await api.remove(articleId);
    toast.success(t('삭제했습니다.'));
    (onDeleted ?? onBack)?.();
  });

  const addComment = () => void run(async () => {
    if (isBlankContent(comment)) {
      toast.error(t('댓글을 입력하세요.'));
      return;
    }
    if (hasPendingImage(comment)) {
      toast.error(t('그림을 올리는 중입니다. 잠시 뒤에 다시 저장하세요.'));
      return;
    }
    await api.saveComment(articleId, comment);
    setComment('');
    await loadComments();
  });

  const saveReply = () => void run(async () => {
    if (!reply || isBlankContent(reply.text)) return;
    if (hasPendingImage(reply.text)) {
      toast.error(t('그림을 올리는 중입니다. 잠시 뒤에 다시 저장하세요.'));
      return;
    }
    await api.saveComment(articleId, reply.text, { parentCommentId: reply.parent.commentId });
    setReply(null);
    await loadComments();
  });

  const saveEdit = () => void run(async () => {
    if (!editing || isBlankContent(editing.text)) return;
    if (hasPendingImage(editing.text)) {
      toast.error(t('그림을 올리는 중입니다. 잠시 뒤에 다시 저장하세요.'));
      return;
    }
    await api.saveComment(articleId, editing.text, { commentId: editing.comment.commentId, parentCommentId: editing.comment.parentCommentId || undefined });
    setEditing(null);
    await loadComments();
  });

  const removeComment = (item: BoardComment) => void run(async () => {
    if (!await confirmDialog({ title: t('댓글 삭제'), message: t('댓글을 삭제할까요?'), confirmLabel: t('삭제'), destructive: true })) return;
    await api.removeComment(articleId, item.commentId);
    await loadComments();
  });

  return (
    <section aria-label={t('글 읽기')} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {onBack && (
          <Button size="sm" variant="outline" onClick={onBack}>
            <ArrowLeft />
            {t('목록')}
          </Button>
        )}
        {onNewWindow && <NewWindowButton onClick={onNewWindow} />}
        {article?.modifyAuth && (
          <>
            <Button size="sm" variant="outline" className="ml-auto" onClick={() => onEdit(article)}>
              <Pencil />
              {t('고치기')}
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={remove}>
              <Trash2 />
              {t('삭제')}
            </Button>
          </>
        )}
      </div>
      {error && <FormAlert type="error">{error}</FormAlert>}
      {article && (
        <article className="flex flex-col gap-3 rounded-md border p-4">
          <header>
            <h2 className="text-lg font-semibold break-all">
              {article.noticeYn === 'Y' && <span className="mr-1.5 rounded bg-primary px-1.5 align-middle text-xs text-primary-foreground">{t('공지')}</span>}
              <CategoryBadge label={categoryLabel(categories, article.articleCatg)} className="mr-1.5 align-middle text-xs font-normal" />
              {article.title}
            </h2>
            <p className="text-xs text-muted-foreground">{[article.authorName, article.regDt].filter(Boolean).join(' · ')}</p>
          </header>
          <FileLinks api={api} articleId={articleId} files={article.fileList ?? []} />
          <BoardContent value={article.contents} />
        </article>
      )}
      <section aria-label={t('댓글')} className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">{t('댓글 {0}', comments.filter((item) => !item.delYn).length)}</h3>
        <ul className="flex flex-col gap-2">
          {comments.map((item) => {
            const canModify = item.modifyAuth ?? item.isModifyAuth ?? false;
            return (
              <li key={item.commentId} className="rounded border p-2" style={{ marginLeft: `${Math.min(item.indent, 5) * 1.25}rem` }}>
                {item.delYn
                  ? <p className="text-xs text-muted-foreground">{t('삭제된 댓글입니다.')}</p>
                  : (
                      <>
                        <p className="mb-1 text-xs text-muted-foreground">{[item.authorName, item.regDt].filter(Boolean).join(' · ')}</p>
                        {editing?.comment.commentId === item.commentId
                          ? (
                              <div className="flex flex-col gap-1">
                                <LazyRichEditor label={t('댓글 고치기')} compact height={180} value={editing.text} onChange={(text) => setEditing((prev) => prev && { ...prev, text })} />
                                <div className="flex justify-end gap-1">
                                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>{t('취소')}</Button>
                                  <Button size="sm" disabled={busy} onClick={saveEdit}>{t('저장')}</Button>
                                </div>
                              </div>
                            )
                          : <BoardContent value={item.contents} />}
                        <div className="mt-1 flex gap-1">
                          <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={() => setReply({ parent: item, text: '' })}>
                            <Reply />
                            {t('답글')}
                          </Button>
                          {canModify && (
                            <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={() => setEditing({ comment: item, text: toEditorHtml(item.contents) })}>
                              <Pencil />
                              {t('고치기')}
                            </Button>
                          )}
                          {canModify && (
                            <Button size="sm" variant="ghost" className="h-6 text-xs" disabled={busy} onClick={() => removeComment(item)}>
                              <Trash2 />
                              {t('삭제')}
                            </Button>
                          )}
                        </div>
                        {reply?.parent.commentId === item.commentId && (
                          <div className="mt-1 flex flex-col gap-1">
                            <LazyRichEditor label={t('{0} 댓글에 답글', item.authorName ?? '')} compact height={160} value={reply.text} onChange={(text) => setReply((prev) => prev && { ...prev, text })} />
                            <div className="flex justify-end gap-1">
                              <Button size="sm" variant="ghost" onClick={() => setReply(null)}>{t('취소')}</Button>
                              <Button size="sm" disabled={busy || isBlankContent(reply.text)} onClick={saveReply}>{t('답글 쓰기')}</Button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-col gap-1">
          <LazyRichEditor label={t('댓글 쓰기')} placeholder={t('댓글을 입력하세요.')} compact height={180} value={comment} onChange={setComment} />
          <div className="flex justify-end">
            <Button size="sm" disabled={busy} onClick={addComment}>{t('댓글 쓰기')}</Button>
          </div>
        </div>
      </section>
    </section>
  );
}

/** 글쓰기 / 고치기 */
export function ArticleWrite({ api, article, draft, onCancel, onSaved }: { api: BoardApi; article: Article | null; /** 새 글에 미리 채울 내용 */ draft?: ArticleDraft; onCancel: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<ArticleForm>(() => ({
    articleId: article?.articleId,
    title: article?.title ?? draft?.title ?? '',
    contents: article ? toEditorHtml(article.contents) : draft?.contents ?? '',
    noticeYn: article?.noticeYn === 'Y' ? 'Y' : 'N',
    articleCatg: article?.articleCatg ?? '',
  }));
  const categories = useArticleCategories(api);
  // 고치는 글의 카테고리가 지금은 고를 수 없는 값(사용 안 함 · 삭제)이어도 그대로 둘 수 있게 보기에 넣는다
  const currentCatg = article?.articleCatg ?? '';
  const keepCurrent = !!currentCatg && !categories.some((item) => item.codeId === currentCatg);
  const [files, setFiles] = useState<File[]>([]);
  const [removeIds, setRemoveIds] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const kept = (article?.fileList ?? []).filter((file) => !removeIds.includes(file.fileId));
  const fileCount = kept.length + files.length;

  const save = async () => {
    if (!form.title.trim()) {
      setError(t('제목을 입력하세요.'));
      document.getElementById('board-title')?.focus();
      return;
    }
    if (form.title.length > 250) {
      setError(t('250자 이하로 입력하세요.'));
      return;
    }
    if (hasPendingImage(form.contents)) {
      setError(t('그림을 올리는 중입니다. 잠시 뒤에 다시 저장하세요.'));
      return;
    }
    setBusy(true);
    try {
      await api.save(form, files, removeIds);
      toast.success(t('저장했습니다.'));
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={article ? t('글 고치기') : t('글쓰기')} className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center gap-1.5">
        <h2 className="mr-auto text-base font-semibold">{article ? t('글 고치기') : t('글쓰기')}</h2>
        <Button size="sm" variant="outline" onClick={onCancel}>{t('취소')}</Button>
        <Button size="sm" disabled={busy} onClick={() => void save()}>
          <Save />
          {t('저장')}
        </Button>
      </div>
      <TextField
        id="board-title"
        label={t('제목')}
        required
        value={form.title}
        onChange={(value) => {
          setForm((prev) => ({ ...prev, title: value }));
          setError('');
        }}
        error={error}
        maxLength={250}
      />
      {(categories.length > 0 || keepCurrent) && (
        <SelectField id="board-category" label={t('카테고리')} className="max-w-xs" value={form.articleCatg ?? ''} onChange={(value) => setForm((prev) => ({ ...prev, articleCatg: value }))}>
          <option value="">{t('선택 안 함')}</option>
          {keepCurrent && <option value={currentCatg}>{currentCatg}</option>}
          {categories.map((item) => <option key={item.codeId} value={item.codeId}>{item.codeName || item.code}</option>)}
        </SelectField>
      )}
      <YnCheckbox id="board-notice" label={t('공지로 올리기')} value={form.noticeYn} onChange={(value) => setForm((prev) => ({ ...prev, noticeYn: value }))} />
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{t('내용')}</span>
        <LazyRichEditor id="board-contents" label={t('내용')} height={420} value={form.contents} onChange={(value) => setForm((prev) => ({ ...prev, contents: value }))} />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            multiple
            className="sr-only"
            aria-label={t('첨부 파일 고르기')}
            onChange={(e) => {
              const chosen = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (fileCount + chosen.length > MAX_BOARD_FILES) {
                toast.error(t('첨부는 {0}개까지 올릴 수 있습니다.', MAX_BOARD_FILES));
                return;
              }
              setFiles((prev) => [...prev, ...chosen]);
            }}
          />
          <Button size="sm" variant="outline" disabled={fileCount >= MAX_BOARD_FILES} onClick={() => fileRef.current?.click()}>
            <FileUp />
            {t('첨부 추가')}
          </Button>
          <span className="text-xs text-muted-foreground">{`${fileCount}/${MAX_BOARD_FILES}`}</span>
        </div>
        <ul aria-label={t('첨부 파일')} className="flex flex-col gap-1">
          {kept.map((file) => (
            <li key={file.fileId} className="flex items-center gap-2 rounded border px-2 py-1 text-sm">
              <span className="flex-1 truncate">{file.fileName}</span>
              <Button variant="ghost" size="icon" className="size-6" aria-label={t('{0} 빼기', file.fileName)} onClick={() => setRemoveIds((prev) => [...prev, file.fileId])}><X /></Button>
            </li>
          ))}
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`} className="flex items-center gap-2 rounded border border-dashed px-2 py-1 text-sm">
              <span className="flex-1 truncate">{file.name}</span>
              <span className="text-xs text-muted-foreground">{t('{0} · 저장 전', formatFileSize(file.size))}</span>
              <Button variant="ghost" size="icon" className="size-6" aria-label={t('{0} 빼기', file.name)} onClick={() => setFiles((prev) => prev.filter((item) => item !== file))}><X /></Button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
