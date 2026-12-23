import type { StoreApi } from 'zustand/vanilla';
import type { AiChatMessage, AiModelOption, AiSqlKind, AiSqlTarget, EditorCapture } from './aiSql';
import { createStore } from 'zustand/vanilla';
import { t } from '@/common/i18n';
import { buildChatRequest, fetchAiMessages, fetchAiModels, formatServerTime, newRequestId, pickModelId, prependMessages, requestAiSql, resetAiMessages, toAssistantMessage, toChatMessages } from './aiSql';

/**
 * AI SQL 채팅 상태. 접속 DB(conuid) 하나에 하나다. 패널을 닫아도 대화 / 입력 중인 질문 / 고른 모델이 남도록 패널 밖에 둔다.
 *
 * - 모델 : 서버가 준 선택지에서 고른다. 고른 모델은 브라우저에 기억한다
 * - 요청 : 한 번에 하나만 보낸다. 취소하면 화면에서만 응답을 버린다(서버는 처리를 마치고 이력에 남긴다)
 * - SQL 은 여기서 편집기에 넣지 않는다
 */

const MODEL_STORAGE_KEY = 'varsql.aiSql.model';

/** SQL 실행 오류(AI 로 오류 수정 대상) */
export interface AiSqlExecuteError {
  sql: string;
  message: string;
}

export interface SendContext {
  schema: string;
  capture: EditorCapture;
  selectedTables: string[];
}

export interface AiChatState {
  /** AI 를 쓸 수 있는지(호출할 수 있는 모델이 있는지). 읽기 전에는 null */
  enabled: boolean | null;
  modelOptions: AiModelOption[];
  modelsLoading: boolean;
  /** 모델 선택지를 읽지 못했다 */
  modelsError: boolean;
  modelId: string;
  messages: AiChatMessage[];
  draft: string;
  loading: boolean;
  historyLoading: boolean;
  historyLoaded: boolean;
  historyError: boolean;
  hasMore: boolean;
  nextCursor: string | null;
  /** 사용자가 직접 고른 요청 대상(없으면 자동) */
  manualTarget: AiSqlTarget | null;
  /** 수정 기준으로 고른 이전 답(다음 한 번의 요청에만 쓴다) */
  baseMessage: AiChatMessage | null;
  setDraft: (draft: string) => void;
  setModelId: (modelId: string) => void;
  setManualTarget: (target: AiSqlTarget | null) => void;
  setBaseMessage: (message: AiChatMessage | null) => void;
  loadModels: (force?: boolean) => Promise<void>;
  loadHistory: (force?: boolean) => Promise<void>;
  loadOlder: () => Promise<number>;
  send: (target: AiSqlTarget, context: SendContext) => Promise<void>;
  fixError: (error: AiSqlExecuteError, context: SendContext) => Promise<void>;
  cancel: (notify?: boolean) => void;
  reset: () => Promise<boolean>;
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 저장소를 쓸 수 없으면 기억하지 않는다
  }
}

/** 실패 사유 문구 */
export function failText(failCode: string | null | undefined): string {
  switch (failCode) {
    case 'NOT_CONFIGURED': return t('사용할 수 있는 AI 모델이 없습니다. 관리자에게 AI 설정을 요청하세요.');
    case 'AUTH': return t('AI 서비스 인증에 실패했습니다. 관리자에게 API Key 확인을 요청하세요.');
    case 'RATE_LIMIT': return t('AI 서비스 사용 한도를 넘었습니다. 잠시 뒤 다시 시도하세요.');
    case 'TIMEOUT': return t('AI 응답 시간이 초과됐습니다. 다시 시도하세요.');
    case 'CONNECT': return t('AI 서비스에 연결하지 못했습니다.');
    case 'SERVER': return t('AI 서비스에 오류가 있습니다. 잠시 뒤 다시 시도하세요.');
    case 'BAD_REQUEST': return t('AI 서비스가 요청을 거부했습니다. 관리자에게 모델 설정 확인을 요청하세요.');
    case 'EMPTY':
    case 'FORMAT': return t('AI 가 SQL 을 만들지 못했습니다. 질문을 바꿔 다시 시도하세요.');
    case 'BUSY': return t('이전 요청을 처리하고 있습니다. 잠시 뒤 다시 시도하세요.');
    case 'DUPLICATE': return t('이미 보낸 요청입니다.');
    case 'TOO_LONG': return t('질문 또는 SQL 이 너무 깁니다.');
    case 'INVALID': return t('질문을 입력하세요.');
    default: return t('AI 요청을 처리하지 못했습니다.');
  }
}

let localSeq = 0;

function localId(): string {
  localSeq += 1;
  return `local-${Date.now()}-${localSeq}`;
}

export function createAiChatStore(conuid: string): StoreApi<AiChatState> {
  let abortController: AbortController | null = null;
  /** 안내 없이 취소한 요청(초기화) */
  const silent = new WeakSet<AbortController>();

  return createStore<AiChatState>((set, get) => {
    const pushNotice = (text: string, kind: AiSqlKind, error: boolean) => {
      set((state) => ({ messages: [...state.messages, { id: localId(), role: 'notice', kind, text, error }] }));
    };

    const execute = async (kind: AiSqlKind, question: AiChatMessage, capture: EditorCapture, data: Record<string, unknown>) => {
      if (get().loading) return;
      const controller = new AbortController();
      abortController = controller;
      set((state) => ({ loading: true, messages: [...state.messages, question] }));
      const markFailed = () => set((state) => ({ messages: state.messages.map((message) => (message.id === question.id ? { ...message, failed: true } : message)) }));
      try {
        const result = await requestAiSql(conuid, kind, data, controller.signal);
        if (controller.signal.aborted) return;
        if (!result.messageId) {
          // 답을 만들지 못한 요청(설정 없음, Provider 오류 등)
          markFailed();
          pushNotice(failText(result.failCode), kind, true);
          return;
        }
        set((state) => ({ messages: [...state.messages, toAssistantMessage(result, result.kind ?? kind, capture)] }));
      } catch (e) {
        if (silent.has(controller)) return;
        if (controller.signal.aborted) {
          pushNotice(t('요청을 취소했습니다.'), kind, false);
        } else {
          markFailed();
          pushNotice(e instanceof Error && e.message ? e.message : failText(null), kind, true);
        }
      } finally {
        if (abortController === controller) {
          abortController = null;
          set({ loading: false });
        }
      }
    };

    return {
      enabled: null,
      modelOptions: [],
      modelsLoading: false,
      modelsError: false,
      modelId: '',
      messages: [],
      draft: '',
      loading: false,
      historyLoading: false,
      historyLoaded: false,
      historyError: false,
      hasMore: false,
      nextCursor: null,
      manualTarget: null,
      baseMessage: null,
      setDraft: (draft) => set({ draft }),
      setModelId: (modelId) => {
        if (modelId) writeStorage(MODEL_STORAGE_KEY, modelId);
        set({ modelId });
      },
      setManualTarget: (manualTarget) => set(manualTarget === 'new' ? { manualTarget, baseMessage: null } : { manualTarget }),
      setBaseMessage: (message) => set({ baseMessage: message?.role === 'assistant' && message.sql ? message : null }),
      loadModels: async (force = false) => {
        const state = get();
        if (state.modelsLoading || (!force && state.enabled !== null)) return;
        set({ modelsLoading: true, modelsError: false });
        try {
          const { enabled, items } = await fetchAiModels(conuid);
          set({ enabled, modelOptions: items, modelId: pickModelId(items, readStorage(MODEL_STORAGE_KEY)) });
        } catch {
          set({ modelsError: true });
        } finally {
          set({ modelsLoading: false });
        }
      },
      loadHistory: async (force = false) => {
        const state = get();
        if (state.historyLoading || (!force && state.historyLoaded)) return;
        set({ historyLoading: true, historyError: false });
        try {
          const page = await fetchAiMessages(conuid);
          // 이력을 기다리는 동안 보낸 질문 / 답은 뒤에 그대로 둔다
          set((current) => ({ messages: prependMessages(current.messages, toChatMessages(page.items)), hasMore: page.hasMore, nextCursor: page.nextCursor, historyLoaded: true }));
        } catch {
          set({ historyError: true });
        } finally {
          set({ historyLoading: false });
        }
      },
      loadOlder: async () => {
        const state = get();
        if (!state.hasMore || !state.nextCursor || state.historyLoading) return 0;
        set({ historyLoading: true, historyError: false });
        try {
          const page = await fetchAiMessages(conuid, state.nextCursor);
          const before = get().messages.length;
          set((current) => ({ messages: prependMessages(current.messages, toChatMessages(page.items)), hasMore: page.hasMore, nextCursor: page.nextCursor }));
          return get().messages.length - before;
        } catch {
          set({ historyError: true });
          return 0;
        } finally {
          set({ historyLoading: false });
        }
      },
      send: async (target, context) => {
        const state = get();
        const text = state.draft.trim();
        if (!text || state.loading) return;
        const requestId = newRequestId();
        const baseMessage = state.baseMessage;
        const built = buildChatRequest({
          requestId,
          schema: context.schema,
          modelId: state.modelId,
          message: text,
          target,
          capture: context.capture,
          messages: state.messages,
          selectedTables: context.selectedTables,
          baseMessage,
        });
        // "새 SQL" / 이전 답 기준은 한 번만 적용한다
        set({ draft: '', manualTarget: null, baseMessage: null });
        await execute(built.kind, {
          id: requestId,
          role: 'user',
          kind: built.kind,
          text,
          selectionOnly: built.selectionOnly,
          baseMessageId: baseMessage?.id ?? null,
          regDt: formatServerTime(new Date()),
        }, context.capture, built.data);
      },
      fixError: async (error, context) => {
        const state = get();
        if (state.loading) return;
        const requestId = newRequestId();
        const text = state.draft.trim();
        set({ draft: '' });
        await execute('fix', { id: requestId, role: 'user', kind: 'fix', text: text || error.message, regDt: formatServerTime(new Date()) }, context.capture, {
          requestId,
          schema: context.schema,
          modelId: state.modelId,
          message: text,
          sql: error.sql,
          errorMessage: error.message,
        });
      },
      cancel: (notify = true) => {
        if (!abortController) return;
        const controller = abortController;
        abortController = null;
        set({ loading: false });
        if (!notify) silent.add(controller);
        controller.abort();
      },
      reset: async () => {
        get().cancel(false);
        try {
          const count = await resetAiMessages(conuid);
          if (count < 0) return false;
          set({ messages: [], hasMore: false, nextCursor: null, historyError: false, manualTarget: null, baseMessage: null, historyLoaded: true });
          return true;
        } catch {
          return false;
        }
      },
    };
  });
}

const stores = new Map<string, StoreApi<AiChatState>>();

/** 접속 DB 의 AI 채팅 저장소(처음 쓸 때 만든다) */
export function aiChatStoreOf(conuid: string): StoreApi<AiChatState> {
  let store = stores.get(conuid);
  if (!store) {
    store = createAiChatStore(conuid);
    stores.set(conuid, store);
  }
  return store;
}

/** 접속 DB 탭을 닫을 때 정리 */
export function disposeAiChatStore(conuid: string) {
  stores.get(conuid)?.getState().cancel(false);
  stores.delete(conuid);
}
