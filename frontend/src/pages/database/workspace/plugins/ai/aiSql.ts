import { request, toForm } from '@/http/axios';

/**
 * AI SQL 채팅의 타입, API, 화면 로직(순수 함수).
 * 대화는 서버(VTAI_CHAT_MESSAGE)에 사용자 + 접속 DB 단위로 저장된다. SQL 은 답의 버튼으로만 편집기에 넣는다.
 */

export type AiSqlStatus = 'SUCCESS' | 'NEED_MORE_SCHEMA' | 'NEED_CLARIFICATION' | 'FAILED';
export type AiSqlKind = 'generate' | 'refine' | 'fix';

/** 모델 선택지(지금 호출할 수 있는 SQL 용 모델) */
export interface AiModelOption {
  value: string;
  label: string;
  providerCode: string;
  providerName: string | null;
  default: boolean;
}

export interface AiSqlParameter {
  name: string;
  description?: string | null;
}

/** 저장되는 메시지 내용. 빈 값은 없다 */
export interface AiChatContent {
  /** 질문(USER) 또는 설명(ASSISTANT) */
  message?: string;
  resultStatus?: AiSqlStatus;
  sql?: string;
  selectionSql?: string;
  tables?: string[];
  parameters?: AiSqlParameter[];
  warnings?: string[];
  /** SQL 문법 검사를 끝까지 통과하지 못한 사유 */
  syntaxWarning?: string;
  missingTables?: string[];
  question?: string;
  failCode?: string;
  selectionOnly?: boolean;
  baseMessageId?: string;
}

/** 생성 / 수정 / 오류 수정 응답 */
export interface AiSqlResult extends AiChatContent {
  messageId: string | null;
  userMessageId: string | null;
  kind?: AiSqlKind;
  regDt?: string | null;
  modelId?: string | null;
  modelName?: string | null;
}

/** 저장된 대화 한 건 */
export interface AiChatMessageItem {
  messageId: string;
  role: 'USER' | 'ASSISTANT';
  kind: AiSqlKind | null;
  modelId: string | null;
  modelName: string | null;
  content: AiChatContent | null;
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  regDt: string | null;
}

export interface AiChatMessagePage {
  items: AiChatMessageItem[];
  hasMore: boolean;
  nextCursor: string | null;
}

/** 편집기 선택 영역(문자 위치. 끝은 끝 문자 다음) */
export interface EditorSelection {
  start: number;
  end: number;
  text: string;
}

/** 요청 시점의 편집기 상태. 답을 적용할 때 그 사이 편집됐는지 확인한다 */
export interface EditorCapture {
  /** SQL 파일 탭 */
  tab: string;
  sql: string;
  selection: EditorSelection | null;
}

/** 화면의 메시지 한 건 */
export interface AiChatMessage {
  id: string;
  /** notice : 화면에서만 만드는 안내(취소, 실패) */
  role: 'user' | 'assistant' | 'notice';
  kind: AiSqlKind;
  text: string;
  status?: AiSqlStatus | null;
  sql?: string | null;
  selectionSql?: string | null;
  tables?: string[];
  warnings?: string[];
  syntaxWarning?: string | null;
  parameters?: AiSqlParameter[];
  missingTables?: string[];
  question?: string | null;
  failCode?: string | null;
  modelName?: string | null;
  regDt?: string | null;
  failed?: boolean;
  pending?: boolean;
  selectionOnly?: boolean;
  baseMessageId?: string | null;
  /** 이 화면에서 보낸 요청의 답에만 있다(되살린 이력에는 없다) */
  capture?: EditorCapture | null;
  error?: boolean;
}

/** 요청 대상 : new = 새 SQL, edit = 현재 SQL 수정 */
export type AiSqlTarget = 'new' | 'edit';

/** AI 호출은 오래 걸릴 수 있다(테이블 고르기 + 생성 + 다시 만들기) */
const AI_TIMEOUT = 300_000;

const base = (conuid: string) => `/databases/${encodeURIComponent(conuid)}/ai`;

export async function fetchAiModels(conuid: string): Promise<{ enabled: boolean; items: AiModelOption[] }> {
  const result = await request({ url: `${base(conuid)}/models`, method: 'get' });
  const item = (result.item ?? {}) as { enabled?: boolean; items?: AiModelOption[] };
  return { enabled: item.enabled === true, items: item.items ?? [] };
}

export async function requestAiSql(conuid: string, kind: AiSqlKind, data: Record<string, unknown>, signal?: AbortSignal): Promise<AiSqlResult> {
  const result = await request({ url: `${base(conuid)}/sql/${kind}`, method: 'post', data: toForm(data), signal, timeout: AI_TIMEOUT });
  return result.item as AiSqlResult;
}

export async function fetchAiMessages(conuid: string, cursor?: string | null, limit = 30): Promise<AiChatMessagePage> {
  const result = await request({ url: `${base(conuid)}/messages`, method: 'get', params: { limit, ...(cursor ? { cursor } : {}) } });
  const item = (result.item ?? {}) as Partial<AiChatMessagePage>;
  return { items: item.items ?? [], hasMore: item.hasMore === true, nextCursor: item.nextCursor ?? null };
}

/** 대화 초기화. 처리 중인 요청이 있으면 -1 */
export async function resetAiMessages(conuid: string): Promise<number> {
  const result = await request({ url: `${base(conuid)}/messages`, method: 'delete' });
  return Number(result.item ?? 0);
}

/** 지금까지의 대화에서 가장 최근에 만든 SQL(없으면 빈 문자열) */
export function lastGeneratedSql(messages: AiChatMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message.role === 'assistant' && message.status === 'SUCCESS' && message.sql) return message.sql;
  }
  return '';
}

/** 요청 대상. 고칠 SQL(편집기 SQL 또는 직전에 만든 SQL)이 없으면 항상 new, 있으면 고른 값(없으면 edit) */
export function resolveTarget(manual: AiSqlTarget | null, editorSql: string, messages: AiChatMessage[]): AiSqlTarget {
  if (!editorSql.trim() && !lastGeneratedSql(messages)) return 'new';
  return manual ?? 'edit';
}

export interface BuildOptions {
  requestId: string;
  schema: string;
  modelId: string;
  message: string;
  target: AiSqlTarget;
  capture: EditorCapture;
  messages: AiChatMessage[];
  selectedTables: string[];
  /** 수정 기준으로 고른 이전 답 */
  baseMessage?: AiChatMessage | null;
}

/**
 * 생성 / 수정 요청.
 * - new : generate. 편집기 SQL 은 보내지 않는다
 * - edit : refine. 고칠 SQL 은 편집기 SQL, 비어 있으면 서버가 직전에 만든 SQL 을 쓴다
 * - 선택 영역 : 편집기 SQL 을 고칠 때만 위치를 보낸다
 * - 이전 답 기준 : refine + baseMessageId. 고칠 SQL 은 서버가 저장된 답에서 읽는다
 */
export function buildChatRequest(options: BuildOptions): { kind: AiSqlKind; data: Record<string, unknown>; selectionOnly: boolean } {
  const { capture, target, baseMessage } = options;
  const data: Record<string, unknown> = { requestId: options.requestId, schema: options.schema, modelId: options.modelId, message: options.message };
  if (options.selectedTables.length > 0) data.selectedTables = options.selectedTables;

  if (baseMessage?.sql) return { kind: 'refine', data: { ...data, baseMessageId: baseMessage.id }, selectionOnly: false };
  if (target === 'new') return { kind: 'generate', data, selectionOnly: false };

  const editorHasSql = capture.sql.trim() !== '';
  const selection = editorHasSql && capture.selection && capture.selection.text.trim() ? capture.selection : null;
  if (editorHasSql) data.currentSql = capture.sql;
  if (selection) {
    data.selectedSql = selection.text;
    data.selectionStart = selection.start;
    data.selectionEnd = selection.end;
  }
  return { kind: 'refine', data, selectionOnly: selection !== null };
}

/** 선택 영역 교체를 지금 편집기에 그대로 적용할 수 있는지(같은 탭이고 그 위치의 내용이 그대로일 때) */
export function canReplaceSelection(capture: EditorCapture | null | undefined, currentTab: string, currentSql: string): boolean {
  if (!capture?.selection) return false;
  if (capture.tab !== currentTab) return false;
  const { start, end, text } = capture.selection;
  return end <= currentSql.length && currentSql.slice(start, end) === text;
}

/** 요청한 뒤 편집기 내용이 바뀌었는지 */
export function isEditorChanged(capture: EditorCapture | null | undefined, currentTab: string, currentSql: string): boolean {
  if (!capture) return false;
  return capture.tab !== currentTab || capture.sql !== currentSql;
}

/** 서버 응답 -> 답 메시지 */
export function toAssistantMessage(result: AiSqlResult, kind: AiSqlKind, capture: EditorCapture | null): AiChatMessage {
  return {
    id: result.messageId ?? newRequestId(),
    role: 'assistant',
    kind,
    text: result.message ?? '',
    status: result.resultStatus ?? null,
    sql: result.sql ?? null,
    selectionSql: result.selectionSql ?? null,
    tables: result.tables ?? [],
    warnings: result.warnings ?? [],
    syntaxWarning: result.syntaxWarning ?? null,
    parameters: result.parameters ?? [],
    missingTables: result.missingTables ?? [],
    question: result.question ?? null,
    failCode: result.failCode ?? null,
    modelName: result.modelName ?? null,
    regDt: result.regDt ?? null,
    capture,
  };
}

/** 저장된 이력 -> 화면 메시지(편집기 상태는 없다) */
export function toChatMessages(items: AiChatMessageItem[]): AiChatMessage[] {
  return items.map((item): AiChatMessage => {
    const content = item.content ?? {};
    const kind = item.kind ?? 'generate';
    if (item.role === 'USER') {
      return {
        id: item.messageId,
        role: 'user',
        kind,
        text: content.message ?? '',
        selectionOnly: content.selectionOnly === true,
        baseMessageId: content.baseMessageId ?? null,
        failed: item.status === 'FAILED',
        pending: item.status === 'PENDING',
        regDt: item.regDt,
      };
    }
    return {
      id: item.messageId,
      role: 'assistant',
      kind,
      text: content.message ?? '',
      status: content.resultStatus ?? (content.sql ? 'SUCCESS' : null),
      sql: content.sql ?? null,
      // 선택 영역 조각은 요청 시점의 편집기 상태가 있어야 적용할 수 있어 되살린 이력에서는 전체 SQL 만 쓴다
      selectionSql: null,
      tables: content.tables ?? [],
      warnings: content.warnings ?? [],
      syntaxWarning: content.syntaxWarning ?? null,
      parameters: content.parameters ?? [],
      missingTables: content.missingTables ?? [],
      question: content.question ?? null,
      failCode: content.failCode ?? null,
      modelName: item.modelName || null,
      regDt: item.regDt,
      capture: null,
    };
  });
}

/** 이전 쪽(older)을 앞에 붙인다. 이미 있는 메시지는 다시 넣지 않는다 */
export function prependMessages(current: AiChatMessage[], older: AiChatMessage[]): AiChatMessage[] {
  const ids = new Set(current.map((message) => message.id));
  return [...older.filter((message) => !ids.has(message.id)), ...current];
}

/** 요청 ID(질문 메시지 ID, 32자) */
export function newRequestId(): string {
  const uuid = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}${Math.random().toString(16).slice(2)}`;
  return uuid.replace(/-/g, '').padEnd(32, '0').slice(0, 32);
}

/** yyyy-MM-dd HH:mm:ss */
export function formatServerTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** 메시지 시각 : 오늘이면 HH:mm, 아니면 yyyy-MM-dd HH:mm */
export function formatMessageTime(regDt: string | null | undefined, now: Date = new Date()): string {
  if (!regDt || regDt.length < 16) return '';
  return regDt.slice(0, 10) === formatServerTime(now).slice(0, 10) ? regDt.slice(11, 16) : regDt.slice(0, 16);
}

/** 기본 선택 모델 : 기억해 둔 모델 > 서버 기본 모델 > 첫 번째 */
export function pickModelId(options: { value: string; default: boolean }[], saved: string | null | undefined): string {
  if (saved && options.some((option) => option.value === saved)) return saved;
  return (options.find((option) => option.default) ?? options[0])?.value ?? '';
}

/** 답의 파라미터 중 파라미터 목록에 없는 이름(답 순서, 중복 없이) */
export function missingParameterNames(parameters: AiSqlParameter[] | null | undefined, existingKeys: Iterable<string>): string[] {
  const existing = new Set([...existingKeys].map((key) => key.trim()).filter(Boolean));
  const names: string[] = [];
  for (const parameter of parameters ?? []) {
    const name = parameter.name?.trim();
    if (name && !existing.has(name) && !names.includes(name)) names.push(name);
  }
  return names;
}
