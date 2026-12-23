import type { AiSqlExecuteError, SendContext } from './aiChatStore';
import type { AiChatMessage } from './aiSql';
import { Bot, Eraser, LoaderCircle, Send, Square, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useStore } from 'zustand';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { LazyDiffViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { copyText } from '@/common/utils/clipboard';
import { aiChatStoreOf, failText } from './aiChatStore';
import { formatMessageTime, resolveTarget } from './aiSql';

/**
 * AI SQL 도우미 패널(SQL 편집기 오른쪽).
 * 대화 상태는 접속 DB 마다 패널 밖(aiChatStore)에 있어 패널을 닫았다 열어도 남는다.
 * SQL 은 답의 버튼으로만 편집기에 적용한다. 자동으로 적용하거나 실행하지 않는다.
 * "SQL 실행" 버튼은 확인을 받은 뒤에만 DB 에서 실행한다(결과는 결과 패널).
 */

export interface AiSqlChatPanelProps {
  conuid: string;
  /** 열린 SQL 파일이 있는지 */
  hasEditor: boolean;
  /** 지금 편집기 상태(요청할 때 잡는다) */
  getContext: () => SendContext;
  /** 가장 최근 SQL 실행 오류(있으면 "AI 로 오류 수정"을 보여 준다) */
  lastError: AiSqlExecuteError | null;
  onReplace: (message: AiChatMessage) => void;
  onInsert: (message: AiChatMessage) => void;
  onSelection: (message: AiChatMessage) => void;
  onCompare: (message: AiChatMessage) => void;
  /** 답의 SQL 을 DB 에서 실행한다(확인은 이 패널이 받는다) */
  onRun: (message: AiChatMessage) => void;
  /** SQL 실행 중인지(실행 버튼을 막는다) */
  executing?: boolean;
  onClose: () => void;
}

/** 답 한 건 */
function AnswerCard({ message, isBase, canApply, canRun, onToggleBase, onRun, onReplace, onInsert, onSelection, onCompare }: {
  message: AiChatMessage;
  isBase: boolean;
  canApply: boolean;
  canRun: boolean;
  onRun: () => void;
  onToggleBase: () => void;
  onReplace: () => void;
  onInsert: () => void;
  onSelection: () => void;
  onCompare: () => void;
}) {
  const copy = async () => {
    try {
      await copyText(message.sql ?? '');
      toast.success(t('복사했습니다.'));
    } catch {
      toast.error(t('복사하지 못했습니다.'));
    }
  };

  /** DB 에서 바로 실행한다. 되돌릴 수 없는 문장일 수 있어 먼저 묻는다 */
  const run = async () => {
    const ok = await confirmDialog({ title: t('SQL 실행'), message: `${t('DB서버에서 실행됩니다')}\n${t('실행하시겠습니까?')}`, confirmLabel: t('실행') });
    if (ok) onRun();
  };

  if (message.status !== 'SUCCESS' || !message.sql) {
    let text = message.text;
    if (message.status === 'NEED_CLARIFICATION') text = message.question || message.text;
    else if (message.status === 'NEED_MORE_SCHEMA') text = t('필요한 테이블을 찾지 못했습니다: {0}', (message.missingTables ?? []).join(', '));
    else if (message.failCode) text = failText(message.failCode);
    return (
      <div className="rounded-md border bg-muted/40 p-2 text-xs whitespace-pre-wrap" data-testid="ai-answer">
        {message.status === 'NEED_CLARIFICATION' && <p className="mb-1 font-medium text-primary">{t('확인이 필요합니다')}</p>}
        {text || t('AI 가 SQL 을 만들지 못했습니다. 질문을 바꿔 다시 시도하세요.')}
      </div>
    );
  }

  return (
    <div className={`rounded-md border p-2 text-xs ${isBase ? 'border-primary' : ''}`} data-testid="ai-answer">
      {message.text && <p className="mb-1.5 whitespace-pre-wrap">{message.text}</p>}
      <pre className="max-h-64 overflow-auto rounded bg-muted p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap" data-testid="ai-answer-sql">{message.sql}</pre>
      {(message.tables?.length ?? 0) > 0 && (
        <p className="mt-1.5 text-muted-foreground">
          {t('테이블')}
          :
          {message.tables?.join(', ')}
        </p>
      )}
      {(message.parameters?.length ?? 0) > 0 && (
        <p className="mt-1 text-muted-foreground">
          {t('파라미터')}
          :
          {' '}
          {message.parameters?.map((parameter) => (parameter.description ? `${parameter.name} (${parameter.description})` : parameter.name)).join(', ')}
        </p>
      )}
      {message.warnings?.map((warning) => <p key={warning} className="mt-1 text-amber-600 dark:text-amber-400">{warning}</p>)}
      {message.syntaxWarning && (
        <p className="mt-1 text-amber-600 dark:text-amber-400" data-testid="ai-syntax-warning">{t('SQL 문법 검사를 통과하지 못했습니다. 실행 전에 확인하세요: {0}', message.syntaxWarning)}</p>
      )}
      <div className="mt-2 flex flex-wrap gap-1">
        {message.selectionSql && message.capture?.selection && (
          <Button size="sm" className="h-6 px-2 text-xs" disabled={!canApply} onClick={onSelection}>{t('선택 영역 바꾸기')}</Button>
        )}
        <Button size="sm" variant="outline" className="h-6 px-2 text-xs" disabled={!canRun} onClick={() => void run()} data-testid="ai-answer-run">{t('SQL 실행')}</Button>
        <Button size="sm" variant={message.selectionSql ? 'outline' : 'default'} className="h-6 px-2 text-xs" disabled={!canApply} onClick={onReplace}>{t('SQL 바꾸기')}</Button>
        <Button size="sm" variant="outline" className="h-6 px-2 text-xs" disabled={!canApply} onClick={onInsert}>{t('커서에 넣기')}</Button>
        <Button size="sm" variant="outline" className="h-6 px-2 text-xs" disabled={!canApply} onClick={onCompare}>{t('비교')}</Button>
        <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={() => void copy()}>{t('복사')}</Button>
        <Button size="sm" variant={isBase ? 'secondary' : 'ghost'} className="h-6 px-2 text-xs" aria-pressed={isBase} onClick={onToggleBase} title={t('다음 질문에서 이 SQL 을 고친다')}>
          {t('이 SQL 수정')}
        </Button>
      </div>
    </div>
  );
}

export function AiSqlChatPanel({ conuid, hasEditor, getContext, lastError, onReplace, onInsert, onSelection, onCompare, onRun, executing = false, onClose }: AiSqlChatPanelProps) {
  const store = aiChatStoreOf(conuid);
  const enabled = useStore(store, (state) => state.enabled);
  const modelOptions = useStore(store, (state) => state.modelOptions);
  const modelsLoading = useStore(store, (state) => state.modelsLoading);
  const modelsError = useStore(store, (state) => state.modelsError);
  const modelId = useStore(store, (state) => state.modelId);
  const messages = useStore(store, (state) => state.messages);
  const draft = useStore(store, (state) => state.draft);
  const loading = useStore(store, (state) => state.loading);
  const historyLoading = useStore(store, (state) => state.historyLoading);
  const historyError = useStore(store, (state) => state.historyError);
  const hasMore = useStore(store, (state) => state.hasMore);
  const manualTarget = useStore(store, (state) => state.manualTarget);
  const baseMessage = useStore(store, (state) => state.baseMessage);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  /** 이전 대화를 앞에 붙이는 중에는 맨 아래로 내리지 않는다 */
  const keepScrollRef = useRef(false);

  useEffect(() => {
    const state = store.getState();
    void state.loadModels();
    void state.loadHistory();
    inputRef.current?.focus();
  }, [store]);

  // 새 메시지가 오면 맨 아래로
  useEffect(() => {
    if (keepScrollRef.current) return;
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, loading]);

  const loadOlder = async () => {
    const list = listRef.current;
    const beforeHeight = list?.scrollHeight ?? 0;
    const beforeTop = list?.scrollTop ?? 0;
    keepScrollRef.current = true;
    try {
      const added = await store.getState().loadOlder();
      // 붙인 만큼 내려 보던 메시지가 그 자리에 있게 한다
      if (added > 0 && list) {
        requestAnimationFrame(() => {
          list.scrollTop = list.scrollHeight - beforeHeight + beforeTop;
        });
      }
    } finally {
      requestAnimationFrame(() => {
        keepScrollRef.current = false;
      });
    }
  };

  const canSend = enabled === true && modelId !== '' && !loading;
  // 고칠 SQL 이 없으면 항상 새 SQL
  const editorSql = hasEditor ? getContext().capture.sql : '';
  const target = baseMessage ? 'edit' : resolveTarget(manualTarget, editorSql, messages);
  const canEdit = baseMessage !== null || resolveTarget('edit', editorSql, messages) === 'edit';

  const send = () => {
    if (!canSend || !draft.trim()) return;
    void store.getState().send(target, getContext());
  };

  const reset = async () => {
    if (!await confirmDialog({ title: t('대화 초기화'), message: t('이 DB 의 AI 대화를 모두 지웁니다. 계속할까요?') })) return;
    if (!await store.getState().reset()) toast.error(t('대화를 초기화하지 못했습니다. 처리 중인 요청이 끝난 뒤 다시 시도하세요.'));
  };

  const baseLine = (baseMessage?.sql ?? '').split('\n').find((line) => line.trim()) ?? '';

  return (
    <section aria-label={t('AI SQL 도우미')} className="flex h-full w-full min-w-0 flex-col" data-testid="ai-sql-panel">
      <div className="flex h-8 shrink-0 items-center gap-1 border-b bg-muted/40 px-2 text-xs font-medium">
        <Bot className="size-4 shrink-0" />
        <span className="shrink-0">{t('AI SQL 도우미')}</span>
        <select
          aria-label={t('AI 모델')}
          className="ml-auto h-6 max-w-40 min-w-0 rounded border border-input bg-background px-1 text-xs text-foreground"
          value={modelId}
          disabled={modelOptions.length === 0}
          onChange={(e) => store.getState().setModelId(e.target.value)}
        >
          {modelOptions.length === 0 && <option value="">{modelsLoading ? t('불러오는 중…') : t('모델 없음')}</option>}
          {modelOptions.map((option) => <option key={option.value} value={option.value}>{option.providerName ? `${option.label} (${option.providerName})` : option.label}</option>)}
        </select>
        <Button variant="ghost" size="icon" className="size-6 shrink-0" aria-label={t('대화 초기화')} title={t('대화 초기화')} disabled={messages.length === 0} onClick={() => void reset()}>
          <Eraser />
        </Button>
        <Button variant="ghost" size="icon" className="size-6 shrink-0" aria-label={t('닫기')} title={t('닫기')} onClick={onClose}>
          <X />
        </Button>
      </div>

      <div ref={listRef} className="min-h-0 flex-1 space-y-2 overflow-auto p-2" data-testid="ai-message-list">
        {enabled === false && (
          <p role="status" className="rounded-md border border-dashed p-2 text-xs text-muted-foreground" data-testid="ai-disabled">
            {t('사용할 수 있는 AI 모델이 없습니다. 관리자에게 AI 설정을 요청하세요.')}
          </p>
        )}
        {modelsError && (
          <p role="alert" className="text-center text-xs text-destructive">
            {t('AI 모델 목록을 읽지 못했습니다.')}
            <Button size="sm" variant="ghost" className="h-auto px-1 text-xs underline" onClick={() => void store.getState().loadModels(true)}>{t('다시 시도')}</Button>
          </p>
        )}
        {hasMore && (
          <div className="text-center">
            <Button size="sm" variant="ghost" className="h-6 text-xs" disabled={historyLoading} onClick={() => void loadOlder()}>{t('이전 대화 더 보기')}</Button>
          </div>
        )}
        {historyError && (
          <p role="alert" className="text-center text-xs text-destructive">
            {t('대화 이력을 읽지 못했습니다.')}
            <Button size="sm" variant="ghost" className="h-auto px-1 text-xs underline" onClick={() => void store.getState().loadHistory(true)}>{t('다시 시도')}</Button>
          </p>
        )}
        {enabled !== false && messages.length === 0 && !historyLoading && !historyError && (
          <p className="p-2 text-xs text-muted-foreground">
            {t('만들고 싶은 SQL 을 말로 적어 보세요. 테이블 / 컬럼 이름과 보낸 SQL 만 AI 서비스로 전달되고, 데이터는 전달되지 않습니다.')}
          </p>
        )}
        {messages.map((message) => {
          if (message.role === 'notice') {
            return <p key={message.id} role={message.error ? 'alert' : 'status'} className={`text-center text-xs ${message.error ? 'text-destructive' : 'text-muted-foreground'}`}>{message.text}</p>;
          }
          if (message.role === 'user') {
            const label = message.kind === 'fix' ? t('오류 수정') : message.selectionOnly ? t('선택 영역만') : '';
            return (
              <div key={message.id} className="flex flex-col items-end" data-testid="ai-question">
                <div className={`max-w-[90%] rounded-md px-2 py-1.5 text-xs whitespace-pre-wrap ${message.failed ? 'bg-destructive/10 text-destructive' : 'bg-primary text-primary-foreground'}`}>
                  {label && <span className="mr-1 rounded bg-background/20 px-1 text-[10px]">{label}</span>}
                  {message.text}
                </div>
                <span className="mt-0.5 text-[10px] text-muted-foreground">
                  {message.failed ? t('실패') : message.pending ? t('응답 대기') : formatMessageTime(message.regDt)}
                </span>
              </div>
            );
          }
          return (
            <div key={message.id}>
              <AnswerCard
                message={message}
                isBase={baseMessage?.id === message.id}
                canApply={hasEditor}
                canRun={!executing}
                onRun={() => onRun(message)}
                onToggleBase={() => {
                  store.getState().setBaseMessage(baseMessage?.id === message.id ? null : message);
                  inputRef.current?.focus();
                }}
                onReplace={() => onReplace(message)}
                onInsert={() => onInsert(message)}
                onSelection={() => onSelection(message)}
                onCompare={() => onCompare(message)}
              />
              <span className="mt-0.5 block text-[10px] text-muted-foreground">{[message.modelName ?? '', formatMessageTime(message.regDt)].filter(Boolean).join(' · ')}</span>
            </div>
          );
        })}
        {loading && (
          <p role="status" className="flex items-center gap-1 text-xs text-muted-foreground">
            <LoaderCircle className="size-3.5 animate-spin" />
            {t('AI 가 SQL 을 만들고 있습니다…')}
          </p>
        )}
      </div>

      <div className="shrink-0 space-y-1 border-t p-2">
        {lastError && enabled === true && (
          <div className="flex items-center gap-1 rounded border border-destructive/40 bg-destructive/5 px-2 py-1 text-xs" data-testid="ai-fix-bar">
            <span className="min-w-0 flex-1 truncate text-destructive" title={lastError.message}>{lastError.message}</span>
            <Button size="sm" variant="outline" className="h-6 shrink-0 px-2 text-xs" disabled={!canSend} onClick={() => void store.getState().fixError(lastError, getContext())}>{t('AI 로 오류 수정')}</Button>
          </div>
        )}
        {baseMessage && (
          <div className="flex items-center gap-1 rounded bg-muted px-2 py-1 text-xs">
            <span className="shrink-0 text-muted-foreground">
              {t('수정 기준')}
              :
            </span>
            <span className="min-w-0 flex-1 truncate font-mono">{baseLine}</span>
            <Button variant="ghost" size="icon" className="size-5 shrink-0" aria-label={t('수정 기준 해제')} onClick={() => store.getState().setBaseMessage(null)}><X /></Button>
          </div>
        )}
        <div className="flex items-center gap-1 text-xs" role="radiogroup" aria-label={t('요청 대상')}>
          <Button size="sm" variant={target === 'new' ? 'secondary' : 'ghost'} className="h-6 px-2 text-xs" role="radio" aria-checked={target === 'new'} onClick={() => store.getState().setManualTarget('new')}>{t('새 SQL')}</Button>
          <Button size="sm" variant={target === 'edit' ? 'secondary' : 'ghost'} className="h-6 px-2 text-xs" role="radio" aria-checked={target === 'edit'} disabled={!canEdit} onClick={() => store.getState().setManualTarget('edit')} title={t('편집기의 SQL 을 고친다. 선택 영역이 있으면 선택 영역만 고친다')}>
            {t('현재 SQL 수정')}
          </Button>
        </div>
        <div className="flex items-end gap-1">
          <textarea
            ref={inputRef}
            aria-label={t('AI 에게 할 질문')}
            className="max-h-40 min-h-16 min-w-0 flex-1 resize-y rounded border border-input bg-background p-1.5 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
            placeholder={t('예: 최근 한 달 게시글 수를 게시판별로 (Enter 전송, Shift+Enter 줄바꿈)')}
            value={draft}
            maxLength={4000}
            disabled={enabled === false}
            onChange={(e) => store.getState().setDraft(e.target.value)}
            onKeyDown={(e) => {
              // 한글 조합 중 Enter 는 보내지 않는다
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              send();
            }}
          />
          {loading
            ? (
                <Button size="icon" variant="outline" className="size-8 shrink-0" aria-label={t('요청 취소')} title={t('요청 취소')} onClick={() => store.getState().cancel()}><Square /></Button>
              )
            : (
                <Button size="icon" className="size-8 shrink-0" aria-label={t('보내기')} title={t('보내기')} disabled={!canSend || !draft.trim()} onClick={send}><Send /></Button>
              )}
        </div>
      </div>
    </section>
  );
}

/** 편집기의 SQL 과 AI 가 만든 SQL 비교. 확인한 뒤 바꾼다 */
export function AiSqlDiffDialog({ original, modified, onApply, onClose }: { original: string; modified: string; onApply: () => void; onClose: () => void }) {
  return (
    <Dialog open title={t('SQL 비교')} onClose={onClose} className="h-[80vh] max-w-5xl">
      <div className="flex h-full min-h-[20rem] flex-col gap-2">
        <p className="text-xs text-muted-foreground">{t('왼쪽은 편집기의 SQL, 오른쪽은 AI 가 만든 SQL 입니다.')}</p>
        <LazyDiffViewer className="min-h-0 flex-1 rounded border" original={original} modified={modified} label={t('SQL 비교')} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>{t('닫기')}</Button>
          <Button size="sm" onClick={onApply}>{t('SQL 바꾸기')}</Button>
        </div>
      </div>
    </Dialog>
  );
}
