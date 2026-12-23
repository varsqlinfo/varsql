import type { AiChatMessage, AiSqlResult, EditorCapture } from '@/pages/database/workspace/plugins/ai/aiSql';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/http/axios', () => ({
  request: api.request,
  toForm: (values: Record<string, unknown>) => values,
}));

const { createAiChatStore, failText } = await import('@/pages/database/workspace/plugins/ai/aiChatStore');
const { buildChatRequest, canReplaceSelection, formatMessageTime, isEditorChanged, lastGeneratedSql, missingParameterNames, pickModelId, prependMessages, resolveTarget, toChatMessages } = await import('@/pages/database/workspace/plugins/ai/aiSql');

const capture = (sql: string, selection: EditorCapture['selection'] = null): EditorCapture => ({ tab: 'tab1', sql, selection });
const answer = (id: string, sql: string): AiChatMessage => ({ id, role: 'assistant', kind: 'generate', text: '', status: 'SUCCESS', sql });

describe('AI SQL 요청 만들기', () => {
  const common = { requestId: 'r1', schema: 'PUBLIC', modelId: 'm1', message: '질문', messages: [], selectedTables: [] };

  it('새 SQL 은 generate 이고 편집기 SQL 을 보내지 않는다', () => {
    const built = buildChatRequest({ ...common, target: 'new', capture: capture('select 1') });
    expect(built.kind).toBe('generate');
    expect(built.data).toEqual({ requestId: 'r1', schema: 'PUBLIC', modelId: 'm1', message: '질문' });
  });

  it('현재 SQL 수정은 refine 이고 선택 영역이 있으면 위치를 보낸다', () => {
    const whole = buildChatRequest({ ...common, target: 'edit', capture: capture('select 1') });
    expect(whole).toMatchObject({ kind: 'refine', selectionOnly: false, data: { currentSql: 'select 1' } });
    expect(whole.data).not.toHaveProperty('selectedSql');

    const part = buildChatRequest({ ...common, target: 'edit', capture: capture('select 1 from A', { start: 7, end: 8, text: '1' }) });
    expect(part).toMatchObject({ kind: 'refine', selectionOnly: true, data: { selectedSql: '1', selectionStart: 7, selectionEnd: 8 } });
  });

  it('편집기가 비어 있으면 고칠 SQL 을 보내지 않는다(서버가 직전에 만든 SQL 을 쓴다)', () => {
    const built = buildChatRequest({ ...common, target: 'edit', capture: capture('  ', { start: 0, end: 1, text: ' ' }) });
    expect(built.kind).toBe('refine');
    expect(built.data).not.toHaveProperty('currentSql');
    expect(built.selectionOnly).toBe(false);
  });

  it('이전 답을 기준으로 고르면 그 답의 ID 만 보낸다', () => {
    const built = buildChatRequest({ ...common, target: 'new', capture: capture('select 1'), baseMessage: answer('a1', 'select 2') });
    expect(built).toMatchObject({ kind: 'refine', data: { baseMessageId: 'a1' } });
    expect(built.data).not.toHaveProperty('currentSql');
  });

  it('고칠 SQL 이 없으면 항상 새 SQL 이다', () => {
    expect(resolveTarget('edit', '', [])).toBe('new');
    expect(resolveTarget(null, 'select 1', [])).toBe('edit');
    expect(resolveTarget('new', 'select 1', [])).toBe('new');
    expect(resolveTarget(null, '', [answer('a1', 'select 2')])).toBe('edit');
    expect(lastGeneratedSql([answer('a1', 'select 1'), answer('a2', 'select 2'), { id: 'u', role: 'user', kind: 'generate', text: 'q' }])).toBe('select 2');
  });
});

describe('AI 답 적용 조건', () => {
  it('선택 영역은 같은 탭이고 그 위치의 내용이 그대로일 때만 바꾼다', () => {
    const base = capture('select 1 from A', { start: 7, end: 8, text: '1' });
    expect(canReplaceSelection(base, 'tab1', 'select 1 from A')).toBe(true);
    expect(canReplaceSelection(base, 'tab2', 'select 1 from A')).toBe(false);
    expect(canReplaceSelection(base, 'tab1', 'select 2 from A')).toBe(false);
    expect(canReplaceSelection(base, 'tab1', 'select')).toBe(false);
    expect(canReplaceSelection(capture('select 1'), 'tab1', 'select 1')).toBe(false);
    expect(canReplaceSelection(null, 'tab1', 'select 1')).toBe(false);
  });

  it('요청한 뒤 편집기가 바뀌었는지 안다', () => {
    expect(isEditorChanged(capture('select 1'), 'tab1', 'select 1')).toBe(false);
    expect(isEditorChanged(capture('select 1'), 'tab1', 'select 2')).toBe(true);
    expect(isEditorChanged(capture('select 1'), 'tab2', 'select 1')).toBe(true);
    expect(isEditorChanged(null, 'tab1', 'x')).toBe(false);
  });

  it('없는 파라미터 이름만 고른다', () => {
    expect(missingParameterNames([{ name: 'a' }, { name: ' b ' }, { name: 'a' }, { name: '' }], ['b', ''])).toEqual(['a']);
    expect(missingParameterNames(null, [])).toEqual([]);
  });
});

describe('AI 대화 이력', () => {
  it('저장된 이력을 화면 메시지로 바꾼다', () => {
    const messages = toChatMessages([
      { messageId: 'q1', role: 'USER', kind: 'refine', modelId: null, modelName: null, content: { message: '질문', selectionOnly: true }, status: 'FAILED', regDt: '2026-12-21 10:00:00' },
      { messageId: 'a1', role: 'ASSISTANT', kind: 'refine', modelId: 'm', modelName: 'Model', content: { message: '설명', resultStatus: 'SUCCESS', sql: 'select 1', selectionSql: '1', tables: ['A'] }, status: 'COMPLETED', regDt: '2026-12-21 10:00:05' },
      { messageId: 'a2', role: 'ASSISTANT', kind: null, modelId: null, modelName: '', content: null, status: 'COMPLETED', regDt: null },
    ]);
    expect(messages[0]).toMatchObject({ role: 'user', text: '질문', selectionOnly: true, failed: true, pending: false });
    // 선택 영역 조각은 되살리지 않는다(요청 시점의 편집기 상태가 없다)
    expect(messages[1]).toMatchObject({ role: 'assistant', status: 'SUCCESS', sql: 'select 1', selectionSql: null, tables: ['A'], modelName: 'Model', capture: null });
    expect(messages[2]).toMatchObject({ kind: 'generate', status: null, sql: null, modelName: null });
  });

  it('이전 쪽을 앞에 붙이고 같은 메시지는 다시 넣지 않는다', () => {
    const merged = prependMessages([answer('a2', 'x')], [answer('a1', 'y'), answer('a2', 'x')]);
    expect(merged.map((message) => message.id)).toEqual(['a1', 'a2']);
  });

  it('시각과 기본 모델', () => {
    const now = new Date(2026, 11, 21, 15, 0, 0);
    expect(formatMessageTime('2026-12-21 10:03:00', now)).toBe('10:03');
    expect(formatMessageTime('2026-12-20 10:03:00', now)).toBe('2026-12-20 10:03');
    expect(formatMessageTime(null, now)).toBe('');
    const options = [{ value: 'a', default: false }, { value: 'b', default: true }];
    expect(pickModelId(options, 'a')).toBe('a');
    expect(pickModelId(options, 'gone')).toBe('b');
    expect(pickModelId([{ value: 'a', default: false }], null)).toBe('a');
    expect(pickModelId([], null)).toBe('');
  });
});

describe('AI 채팅 저장소', () => {
  beforeEach(() => {
    api.request.mockReset();
    localStorage.clear();
  });

  const context = { schema: 'PUBLIC', capture: capture(''), selectedTables: [] };
  const success: AiSqlResult = { messageId: 'a1', userMessageId: 'q1', kind: 'generate', resultStatus: 'SUCCESS', sql: 'select 1', message: '설명', modelName: 'Model' };

  it('모델 선택지를 읽고 고른 모델을 기억한다', async () => {
    api.request.mockResolvedValueOnce({ item: { enabled: true, items: [{ value: 'm1', label: 'M1', default: false }, { value: 'm2', label: 'M2', default: true }] } });
    const store = createAiChatStore('con1');
    await store.getState().loadModels();
    expect(store.getState()).toMatchObject({ enabled: true, modelId: 'm2' });
    store.getState().setModelId('m1');
    expect(localStorage.getItem('varsql.aiSql.model')).toBe('m1');
    // 한 번 읽었으면 다시 읽지 않는다
    await store.getState().loadModels();
    expect(api.request).toHaveBeenCalledTimes(1);
  });

  it('질문을 보내면 질문과 답이 대화에 남는다', async () => {
    api.request.mockResolvedValueOnce({ item: success });
    const store = createAiChatStore('con 1');
    store.getState().setDraft('  목록  ');
    await store.getState().send('new', context);

    expect(api.request).toHaveBeenCalledWith(expect.objectContaining({ url: '/databases/con%201/ai/sql/generate', method: 'post' }));
    expect(api.request.mock.calls[0][0].data).toMatchObject({ message: '목록', schema: 'PUBLIC' });
    const { messages, draft, loading } = store.getState();
    expect(draft).toBe('');
    expect(loading).toBe(false);
    expect(messages.map((message) => message.role)).toEqual(['user', 'assistant']);
    expect(messages[1]).toMatchObject({ id: 'a1', sql: 'select 1', status: 'SUCCESS' });
  });

  it('빈 질문과 처리 중에는 보내지 않는다', async () => {
    const store = createAiChatStore('con1');
    store.getState().setDraft('   ');
    await store.getState().send('new', context);
    expect(api.request).not.toHaveBeenCalled();
  });

  it('답을 만들지 못하면 질문을 실패로 표시하고 사유를 보여 준다', async () => {
    api.request.mockResolvedValueOnce({ item: { messageId: null, userMessageId: 'q1', resultStatus: 'FAILED', failCode: 'AUTH' } });
    const store = createAiChatStore('con1');
    store.getState().setDraft('목록');
    await store.getState().send('new', context);
    const { messages } = store.getState();
    expect(messages[0]).toMatchObject({ role: 'user', failed: true });
    expect(messages[1]).toMatchObject({ role: 'notice', error: true, text: failText('AUTH') });
  });

  it('요청이 실패하면 오류 메시지를 대화에 남긴다', async () => {
    api.request.mockRejectedValueOnce(new Error('network down'));
    const store = createAiChatStore('con1');
    store.getState().setDraft('목록');
    await store.getState().send('new', context);
    expect(store.getState().messages[1]).toMatchObject({ role: 'notice', error: true, text: 'network down' });
    expect(store.getState().loading).toBe(false);
  });

  it('취소하면 늦게 온 답을 버린다', async () => {
    let resolve: (value: unknown) => void = () => {};
    api.request.mockImplementationOnce(async () => new Promise((done) => {
      resolve = done;
    }));
    const store = createAiChatStore('con1');
    store.getState().setDraft('목록');
    const sending = store.getState().send('new', context);
    expect(store.getState().loading).toBe(true);
    store.getState().cancel(false);
    expect(store.getState().loading).toBe(false);
    resolve({ item: success });
    await sending;
    expect(store.getState().messages.map((message) => message.role)).toEqual(['user']);
  });

  it('오류 수정은 SQL 과 오류 메시지를 보낸다', async () => {
    api.request.mockResolvedValueOnce({ item: { ...success, kind: 'fix' } });
    const store = createAiChatStore('con1');
    await store.getState().fixError({ sql: 'select x', message: 'Column x not found' }, context);
    expect(api.request.mock.calls[0][0]).toMatchObject({ url: '/databases/con1/ai/sql/fix', data: { sql: 'select x', errorMessage: 'Column x not found' } });
    expect(store.getState().messages[0]).toMatchObject({ role: 'user', kind: 'fix', text: 'Column x not found' });
  });

  it('이력을 한 번만 읽고 이전 쪽을 앞에 붙인다', async () => {
    const item = (id: string) => ({ messageId: id, role: 'USER', kind: 'generate', modelId: null, modelName: null, content: { message: id }, status: 'COMPLETED', regDt: null });
    api.request.mockResolvedValueOnce({ item: { items: [item('q3'), item('q4')], hasMore: true, nextCursor: 'q3' } });
    const store = createAiChatStore('con1');
    await store.getState().loadHistory();
    await store.getState().loadHistory();
    expect(api.request).toHaveBeenCalledTimes(1);

    api.request.mockResolvedValueOnce({ item: { items: [item('q1'), item('q2')], hasMore: false, nextCursor: null } });
    expect(await store.getState().loadOlder()).toBe(2);
    expect(api.request.mock.calls[1][0].params).toMatchObject({ cursor: 'q3' });
    expect(store.getState().messages.map((message) => message.id)).toEqual(['q1', 'q2', 'q3', 'q4']);
    expect(store.getState().hasMore).toBe(false);
  });

  it('초기화하면 대화를 비운다. 서버가 거부하면 그대로 둔다', async () => {
    api.request.mockResolvedValueOnce({ item: success });
    const store = createAiChatStore('con1');
    store.getState().setDraft('목록');
    await store.getState().send('new', context);

    api.request.mockResolvedValueOnce({ item: -1 });
    expect(await store.getState().reset()).toBe(false);
    expect(store.getState().messages).toHaveLength(2);

    api.request.mockResolvedValueOnce({ item: 2 });
    expect(await store.getState().reset()).toBe(true);
    expect(store.getState().messages).toHaveLength(0);
  });
});
