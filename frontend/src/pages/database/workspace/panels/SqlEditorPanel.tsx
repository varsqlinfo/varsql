import type { PanelComponentProps } from '@daracl/layout/react';
import type { OnMount } from '@monaco-editor/react';
import type { SideItem } from '../components/SideBar';
import type { AiChatMessage, EditorCapture } from '../plugins/ai/aiSql';
import type { SqlFileSummary } from '../sqlFileApis';
import Editor from '@monaco-editor/react';
import { AlignLeft, Braces, CircleHelp, FilePlus, FolderOpen, ListTree, Map as MapIcon, Play, Redo2, Replace, Save, SaveAll, Send, Square, Undo2, WrapText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { codeBlockHtml } from '@/common/board/content';
import { choiceDialog } from '@/common/components/ConfirmDialog';
import { monaco } from '@/common/components/SqlEditor/monaco';
import { EDITOR_SCROLLBAR, MONACO_CONTAINER_CLASS } from '@/common/components/SqlEditor/options';
import { monacoOverflowNode } from '@/common/components/SqlEditor/overflowNode';
import { Button } from '@/common/components/ui/button';
import { useDarkMode } from '@/common/hooks/useDarkMode';
import { useHorizontalWheel } from '@/common/hooks/useHorizontalWheel';
import { t } from '@/common/i18n';
import { SendNoteDialog } from '@/common/notes/SendNoteDialog';
import { sqlParamNames, statementStartLines } from '@/common/utils/sql';
import { formatSql } from '../apis';
import { ExecutingOverlay } from '../components/ExecutingOverlay';
import { readSide, SIDE_KEYS, SideBar, writeSide } from '../components/SideBar';
import { SqlFileListPane } from '../components/SqlFileListPane';
import { SqlFileNameDialog } from '../components/SqlFileNameDialog';
import { SqlFileTabs } from '../components/SqlFileTabs';
import { paramValueId, SqlParamPanel } from '../components/SqlParamPanel';
import { loadObjectColumns, loadObjectList } from '../objectMetaCache';
import { setAiEditorBridge } from '../plugins/ai/aiEditorBridge';
import { canReplaceSelection, isEditorChanged, missingParameterNames } from '../plugins/ai/aiSql';
import { AiSqlDiffDialog } from '../plugins/ai/AiSqlChatPanel';
import { findObjectAt, registerSqlCompletion, setCompletionSource } from '../sqlCompletion';
import { isDirty, missingParams, newParamRow, serializeSqlParam, useSqlTabs, useSqlTabStore } from '../sqlTabs';
import { defaultSchemaOf, limitOptions, schemaListOf, useWorkspace } from '../store';
import { openTextDiffWindow } from '../tools/AboutDialogs';
import { ConvertTextDialog } from '../tools/ConvertTextDialog';
import { toMonacoOptions, useEditorSettings } from '../tools/editorSettings';
import { getFormatSettings } from '../tools/formatSettings';
import { matchesShortcut, shortcutCommandLabel, toMonacoKeybinding, useShortcutSettings, withShortcut } from '../tools/shortcutSettings';
import { TemplateHelpDialog } from '../tools/TemplateHelpDialog';

type CodeEditor = Parameters<OnMount>[0];

const MARKER_OWNER = 'varsql-sql';

/** SQL 파일 하나의 편집기 모델 경로(탭마다 모델을 따로 두어 되돌리기 기록과 스크롤을 유지한다) */
export function sqlModelPath(conuid: string, sqlId: string): string {
  return `varsql-sql/${conuid}/${sqlId}.sql`;
}

/** 닫은 탭의 편집기 모델 정리 */
export function disposeSqlModels(conuid: string, sqlIds: string[]) {
  sqlIds.forEach((sqlId) => monaco.editor.getModel(monaco.Uri.parse(sqlModelPath(conuid, sqlId)))?.dispose());
}

type NameDialog = { mode: 'new' } | { mode: 'rename'; sqlId: string; title: string } | null;

/** 실행 대상 SQL 과 그 시작 줄(1부터) */
export interface ExecuteTarget {
  sql: string;
  startLine: number;
}

/** 실행할 SQL: 선택 영역이 있으면 선택 영역, 없으면 전체(기존 SQL 화면과 같음) */
export function getExecuteTarget(editor: CodeEditor): ExecuteTarget {
  const model = editor.getModel();
  if (!model) return { sql: '', startLine: 1 };
  const selection = editor.getSelection();
  if (selection && !selection.isEmpty()) return { sql: model.getValueInRange(selection), startLine: selection.startLineNumber };
  return { sql: model.getValue(), startLine: 1 };
}

/** 오류 문장 순번(0부터)을 편집기 줄 번호로 바꾼다. 알 수 없으면 undefined */
export function errorLineOf(target: ExecuteTarget, statementIndex: number): number | undefined {
  const offset = statementStartLines(target.sql)[statementIndex];
  return offset == null ? undefined : target.startLine + offset;
}

/** 툴바 구분선 */
function ToolbarDivider() {
  return <span className="mx-1 h-4 w-px shrink-0 bg-border" aria-hidden="true" />;
}

/** SQL Editor(Monaco) + SQL 파일 탭. 단축키(기본 Ctrl+Enter 실행, Shift+Alt+F 포맷, Ctrl+S 저장, Ctrl+Shift+S 모두 저장)는 설정 > 단축키 설정에서 바꾼다 */
export function SqlEditorPanel({ panel }: PanelComponentProps) {
  const conuid = useWorkspace((state) => state.conuid);
  const executing = useWorkspace((state) => state.executing);
  const error = useWorkspace((state) => state.error);
  const runSql = useWorkspace((state) => state.runSql);
  const cancel = useWorkspace((state) => state.cancel);
  const limit = useWorkspace((state) => state.limit);
  const setLimit = useWorkspace((state) => state.setLimit);
  const limitSelectRow = useWorkspace((state) => state.info.limitSelectRow);
  const setEditorInsert = useWorkspace((state) => state.setEditorInsert);
  const setEditorCommand = useWorkspace((state) => state.setEditorCommand);
  const openComponent = useWorkspace((state) => state.openComponent);
  const setBoardDraft = useWorkspace((state) => state.setBoardDraft);
  const setResultKey = useWorkspace((state) => state.setResultKey);
  const editorRef = useRef<CodeEditor | null>(null);
  // 지금 떠 있는 편집기(단축키를 다시 등록할 때 쓴다. 파일을 모두 닫았다 열면 새 편집기가 된다)
  const [mountedEditor, setMountedEditor] = useState<CodeEditor | null>(null);
  // 설정 > 단축키 설정
  const shortcuts = useShortcutSettings(conuid);
  // 툴바가 좁아 가로 스크롤이 생기면 휠로 좌우 이동한다
  const toolbarRef = useHorizontalWheel<HTMLDivElement>();
  // 본문 테마(이 DB 의 도구 > 테마설정)가 바뀌면 편집기 색도 바뀐다
  const dark = useDarkMode();

  // 자동완성(기존 편집기 hint): 보고 있는 스키마의 테이블 / 뷰 / 컬럼
  const schema = useWorkspace((state) => state.schema);
  const info = useWorkspace((state) => state.info);
  // 실행계획: 지원하는 DB 에서만 버튼 / 메뉴를 보여 준다
  const explainSql = useWorkspace((state) => state.explainSql);
  const planLoading = useWorkspace((state) => state.planLoading);
  const planSupported = info.executionPlan?.supported === true;
  useEffect(() => {
    registerSqlCompletion();
    setCompletionSource(conuid, {
      dbType: info.type,
      schema,
      defaultSchema: defaultSchemaOf(info),
      schemas: schemaListOf(info),
      loadObjects: async (type, target) => (await loadObjectList(conuid, type, target)).map((item) => ({
        name: item.name,
        type,
        remarks: item.remarks ?? undefined,
      })),
      // 컬럼은 객체 목록에 함께 온 것을 쓴다(없는 것만 서버에서 읽는다 — objectMetaCache)
      loadColumns: async (type, name, target) => loadObjectColumns(conuid, type, name, target),
    });
  }, [conuid, schema, info]);
  useEffect(() => () => setCompletionSource(conuid, null), [conuid]);

  const tabStore = useSqlTabStore();
  const tabStatus = useSqlTabs((state) => state.status);
  const tabError = useSqlTabs((state) => state.error);
  const activeTab = useSqlTabs((state) => state.tabs.find((tab) => tab.sqlId === state.activeId) ?? null);
  const anyDirty = useSqlTabs((state) => state.tabs.some(isDirty));
  const activeId = activeTab?.sqlId ?? null;
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  // 처음 연 모델에만 저장된 커서를 둔다
  const positionedRef = useRef(new Set<string>());
  const [nameDialog, setNameDialog] = useState<NameDialog>(null);
  // 편집기 왼쪽 세로 줄에서 펴 둔 항목(없으면 null). 기억해 둔다(기존 sqlFileConfig.enable)
  const [sideActive, setSideActiveState] = useState(() => readSide(SIDE_KEYS.editor));
  const setSideActive = (id: string | null) => {
    writeSide(SIDE_KEYS.editor, id);
    setSideActiveState(id);
  };
  const [paramOpen, setParamOpen] = useState(false);
  // AI SQL 도우미는 따로 떨어진 컴포넌트 패널(plugins/ai)이다. 여는 버튼은 상단 메뉴(게시판 옆)에 있다
  const [aiDiff, setAiDiff] = useState<{ original: string; message: AiChatMessage } | null>(null);

  // SQL 보내기(쪽지): 선택 영역이 있으면 선택 영역, 없으면 전체
  const [sendSql, setSendSql] = useState<string | null>(null);
  // 동적 SQL(#{이름}, {{if}} …) 도움말
  const [sqlHelpOpen, setSqlHelpOpen] = useState(false);
  // 텍스트 변환: 선택 영역을 데이터로 연다(기존 SQL 툴바 "텍스트 변환")
  const [convertSource, setConvertSource] = useState<string | null>(null);
  /** 실행 취소 / 다시 실행(편집기로 초점을 돌린다) */
  const editorAction = (action: 'undo' | 'redo') => {
    const editor = editorRef.current;
    editor?.focus();
    editor?.trigger('toolbar', action, null);
  };
  // 설정 > Editor 설정(글꼴, 탭, 화면 표시). 저장하면 바로 반영된다
  const editorSettings = useEditorSettings(conuid);
  // 기존 툴바의 줄바꿈 / 미니맵 토글. 처음 상태는 Editor 설정을 따른다
  const [wordWrap, setWordWrap] = useState(editorSettings.wordWrap);
  const [minimap, setMinimap] = useState(editorSettings.minimap);
  useEffect(() => {
    setWordWrap(editorSettings.wordWrap);
    setMinimap(editorSettings.minimap);
  }, [editorSettings.wordWrap, editorSettings.minimap]);
  // 탭 설정은 모델(파일)마다 가지므로 이미 열린 SQL 탭에도 넣어 준다
  useEffect(() => {
    monaco.editor.getModels()
      .filter((model) => model.uri.path.includes(`varsql-sql/${conuid}/`))
      .forEach((model) => model.updateOptions({ tabSize: editorSettings.tabSize, insertSpaces: editorSettings.insertSpaces }));
  }, [conuid, activeId, editorSettings.tabSize, editorSettings.insertSpaces]);

  // 탭별 마지막 실행 범위. 오류 문장 순번을 편집기 줄로 바꿀 때 쓴다
  const lastRunRef = useRef(new Map<string, ExecuteTarget>());

  const run = () => {
    const editor = editorRef.current;
    const sqlId = activeIdRef.current;
    const tab = tabStore.getState().tabs.find((item) => item.sqlId === sqlId);
    if (!editor || !sqlId || !tab) return;
    const target = getExecuteTarget(editor);
    // SQL 에 쓰인 파라미터 중 값 줄이 없으면 줄을 만들고 입력을 받는다(기존 sqlParamCheck)
    const missing = missingParams(sqlParamNames(target.sql), tab.params);
    if (missing.length > 0) {
      const kept = tab.params.filter((row) => row.key.trim() !== '' || row.value.trim() !== '');
      const added = missing.map((name) => newParamRow(name));
      tabStore.getState().setParams(sqlId, [...kept, ...added]);
      setParamOpen(true);
      toast.warning(t('파라미터 값을 입력하세요: {0}', missing.join(', ')));
      requestAnimationFrame(() => document.getElementById(paramValueId(added[0].id))?.focus());
      return;
    }
    editor.focus();
    lastRunRef.current.set(sqlId, target);
    void runSql(target.sql, { key: sqlId, sqlParam: serializeSqlParam(tab.params) });
  };

  /**
   * 실행계획(선택 영역 또는 전체). 실행과 같이 파라미터 값을 먼저 확인한다.
   * 실행계획 버튼 / 편집기 메뉴를 눌렀을 때만 구한다(단축키나 SQL 실행, 탭 이동으로는 구하지 않는다).
   */
  const explain = () => {
    const editor = editorRef.current;
    const sqlId = activeIdRef.current;
    const tab = tabStore.getState().tabs.find((item) => item.sqlId === sqlId);
    if (!editor || !sqlId || !tab) return;
    const target = getExecuteTarget(editor);
    const missing = missingParams(sqlParamNames(target.sql), tab.params);
    if (missing.length > 0) {
      const kept = tab.params.filter((row) => row.key.trim() !== '' || row.value.trim() !== '');
      const added = missing.map((name) => newParamRow(name));
      tabStore.getState().setParams(sqlId, [...kept, ...added]);
      setParamOpen(true);
      toast.warning(t('파라미터 값을 입력하세요: {0}', missing.join(', ')));
      requestAnimationFrame(() => document.getElementById(paramValueId(added[0].id))?.focus());
      return;
    }
    editor.focus();
    void explainSql(target.sql, { key: sqlId, sqlParam: serializeSqlParam(tab.params) });
  };

  const format = async () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    const selection = editor.getSelection();
    const range = selection && !selection.isEmpty() ? selection : model.getFullModelRange();
    const text = model.getValueInRange(range);
    if (!text.trim()) return;
    try {
      // 설정 > SQL 포맷 설정에서 정한 모양으로 포맷한다
      const formatted = await formatSql(conuid, text, await getFormatSettings(conuid));
      editor.executeEdits('format', [{ range, text: formatted }]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      // 버튼으로 포맷한 뒤에도 바로 Ctrl+Enter 를 쓸 수 있게 편집기로 포커스를 돌린다
      editor.focus();
    }
  };

  const save = async () => {
    if (!activeIdRef.current) return;
    try {
      await tabStore.getState().save(activeIdRef.current);
      toast.success(t('저장했습니다.'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const saveAll = async () => {
    try {
      await tabStore.getState().saveAll();
      toast.success(t('모두 저장했습니다.'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  /** 저장 안 한 탭이 있으면 저장할지 묻는다. 계속하면 true */
  const confirmDiscard = async (sqlIds: string[]) => {
    const dirty = tabStore.getState().tabs.filter((tab) => sqlIds.includes(tab.sqlId) && isDirty(tab));
    if (dirty.length === 0) return true;
    const choice = await choiceDialog({
      title: t('저장하지 않은 변경'),
      message: dirty.length === 1 ? t('\'{0}\' 의 변경 내용을 저장할까요?', dirty[0].sqlTitle) : t('저장하지 않은 파일이 {0}개 있습니다. 저장할까요?', dirty.length),
      confirmLabel: t('저장 후 닫기'),
      secondaryLabel: t('저장하지 않고 닫기'),
    });
    if (choice === 'cancel') return false;
    if (choice === 'confirm') {
      for (const tab of dirty) await tabStore.getState().save(tab.sqlId);
    }
    return true;
  };

  const tabAction = async (sqlIds: string[], action: () => Promise<void>) => {
    try {
      if (!await confirmDiscard(sqlIds)) return;
      await action();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const closeTab = (sqlId: string) => void tabAction([sqlId], () => tabStore.getState().close(sqlId));
  const closeOthers = (sqlId: string) => void tabAction(tabStore.getState().tabs.filter((tab) => tab.sqlId !== sqlId).map((tab) => tab.sqlId), () => tabStore.getState().closeOthers(sqlId));
  const closeAll = () => void tabAction(tabStore.getState().tabs.map((tab) => tab.sqlId), () => tabStore.getState().closeAll());
  const moveTab = (sqlId: string, toIndex: number) => {
    tabStore.getState().move(sqlId, toIndex).catch((e: Error) => toast.error(e.message));
  };
  const openRename = (sqlId: string) => {
    const tab = tabStore.getState().tabs.find((item) => item.sqlId === sqlId);
    if (tab) setNameDialog({ mode: 'rename', sqlId, title: tab.sqlTitle });
  };
  const renameFromList = (file: SqlFileSummary) => setNameDialog({ mode: 'rename', sqlId: file.sqlId, title: file.sqlTitle });

  // 실행 / 포맷 단축키가 최신 함수를 부르도록 ref 에 둔다
  // 편집기 메뉴의 Diff: 고른 글(없으면 전체)을 Text Diff 왼쪽에 넣어 연다(기존 contextItems 의 Diff)
  const openDiff = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const selection = editor.getSelection();
    const selected = selection && !selection.isEmpty() ? editor.getModel()?.getValueInRange(selection) : '';
    // 고른 글(없으면 전체)을 새 창의 왼쪽에 채워 연다
    if (!openTextDiffWindow(selected || editor.getValue())) toast.error(t('새 창을 열지 못했습니다. 브라우저의 팝업 차단을 확인하세요.'));
  };
  // 편집기 메뉴의 게시판에 추가: 고른 SQL(없으면 전체)을 코드 블록으로 채운 게시판 글쓰기를 연다
  const addToBoard = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const selection = editor.getSelection();
    const selected = selection && !selection.isEmpty() ? editor.getModel()?.getValueInRange(selection) : '';
    const sql = selected || editor.getValue();
    if (!sql.trim()) {
      toast.warning(t('게시판에 넣을 SQL 이 없습니다.'));
      return;
    }
    if (!openComponent) return;
    setBoardDraft({ title: activeTab?.sqlTitle ?? '', contents: codeBlockHtml(sql) });
    openComponent('board');
  };
  /** AI 요청 / 적용에 쓰는 지금 편집기 상태(탭, 전체 SQL, 선택 영역의 문자 위치) */
  const aiCapture = (): EditorCapture => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const tab = activeIdRef.current ?? '';
    if (!editor || !model) return { tab, sql: '', selection: null };
    const selection = editor.getSelection();
    return {
      tab,
      sql: model.getValue(),
      selection: selection && !selection.isEmpty()
        ? { start: model.getOffsetAt(selection.getStartPosition()), end: model.getOffsetAt(selection.getEndPosition()), text: model.getValueInRange(selection) }
        : null,
    };
  };
  const aiContext = () => ({ schema, capture: aiCapture(), selectedTables: [] });

  /** AI 답의 파라미터 중 값 줄이 없는 것을 파라미터 패널에 더한다 */
  const addAiParams = (message: AiChatMessage) => {
    const sqlId = activeIdRef.current;
    const tab = tabStore.getState().tabs.find((item) => item.sqlId === sqlId);
    if (!sqlId || !tab) return;
    const names = missingParameterNames(message.parameters, tab.params.map((row) => row.key));
    if (names.length === 0) return;
    const kept = tab.params.filter((row) => row.key.trim() !== '' || row.value.trim() !== '');
    tabStore.getState().setParams(sqlId, [...kept, ...names.map((name) => newParamRow(name))]);
    setParamOpen(true);
  };

  /** 편집기 내용을 바꾼다(되돌리기 기록에 남는다) */
  const aiEdit = (startOffset: number, endOffset: number, text: string) => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    if (!editor || !model) return;
    const start = model.getPositionAt(startOffset);
    const end = model.getPositionAt(endOffset);
    editor.pushUndoStop();
    editor.executeEdits('ai-sql', [{ range: new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column), text, forceMoveMarkers: true }]);
    editor.pushUndoStop();
    editor.focus();
  };

  const aiReplaceAll = (message: AiChatMessage) => {
    const model = editorRef.current?.getModel();
    if (!model || !message.sql) return;
    aiEdit(0, model.getValueLength(), message.sql);
    addAiParams(message);
  };

  /** SQL 바꾸기: 요청한 뒤 편집기가 바뀌었으면 비교 화면에서 확인하고 바꾼다 */
  const aiReplace = (message: AiChatMessage) => {
    const capture = aiCapture();
    if (!message.sql) return;
    if (capture.sql.trim() !== '' && (!message.capture || isEditorChanged(message.capture, capture.tab, capture.sql))) {
      setAiDiff({ original: capture.sql, message });
      return;
    }
    aiReplaceAll(message);
  };

  /** 커서 위치(선택 영역이 있으면 선택 영역)에 넣기 */
  const aiInsert = (message: AiChatMessage) => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const selection = editor?.getSelection();
    if (!editor || !model || !selection || !message.sql) return;
    aiEdit(model.getOffsetAt(selection.getStartPosition()), model.getOffsetAt(selection.getEndPosition()), message.sql);
    addAiParams(message);
  };

  /** 선택 영역 바꾸기: 요청할 때 선택했던 위치의 내용이 그대로일 때만 */
  const aiReplaceSelection = (message: AiChatMessage) => {
    const capture = aiCapture();
    if (!message.selectionSql || !message.capture?.selection) return;
    if (!canReplaceSelection(message.capture, capture.tab, capture.sql)) {
      toast.warning(t('요청한 뒤 편집기 내용이 바뀌어 선택 영역을 바꿀 수 없습니다. 비교 화면에서 확인하세요.'));
      if (message.sql) setAiDiff({ original: capture.sql, message });
      return;
    }
    aiEdit(message.capture.selection.start, message.capture.selection.end, message.selectionSql);
    addAiParams(message);
  };

  // 가장 최근 실행 오류(이 탭에서 실행한 SQL)
  const lastRun = activeId ? lastRunRef.current.get(activeId) : undefined;
  const aiLastError = error && lastRun ? { sql: lastRun.sql, message: error.message } : null;

  // AI 컴포넌트(다른 패널)에 편집기 상태와 적용 동작을 알려 준다. 동작은 항상 지금 것을 부르게 ref 로 넘긴다
  const aiActionsRef = useRef({ aiContext, aiReplace, aiInsert, aiReplaceSelection, aiCapture });
  aiActionsRef.current = { aiContext, aiReplace, aiInsert, aiReplaceSelection, aiCapture };
  const hasEditor = activeTab !== null;
  const aiErrorSql = aiLastError?.sql ?? null;
  const aiErrorMessage = aiLastError?.message ?? null;
  useEffect(() => setAiEditorBridge(conuid, {
    hasEditor,
    lastError: aiErrorSql !== null && aiErrorMessage !== null ? { sql: aiErrorSql, message: aiErrorMessage } : null,
    getContext: () => aiActionsRef.current.aiContext(),
    onReplace: (message) => aiActionsRef.current.aiReplace(message),
    onInsert: (message) => aiActionsRef.current.aiInsert(message),
    onSelection: (message) => aiActionsRef.current.aiReplaceSelection(message),
    onCompare: (message) => setAiDiff({ original: aiActionsRef.current.aiCapture().sql, message }),
  }), [conuid, hasEditor, aiErrorSql, aiErrorMessage]);

  const actionsRef = useRef({ run, explain, format, save, saveAll, openDiff, addToBoard, cancel });
  actionsRef.current = { run, explain, format, save, saveAll, openDiff, addToBoard, cancel };

  // 편집기 명령과 단축키. 단축키 설정이 바뀌면 지우고 다시 등록한다(편집기는 keydown 을 위로 보내지 않으므로 저장도 편집기에 등록한다)
  useEffect(() => {
    const editor = mountedEditor;
    if (!editor) return undefined;
    const keys = monaco as unknown as Parameters<typeof toMonacoKeybinding>[1];
    const binding = (command: keyof typeof shortcuts) => {
      const value = toMonacoKeybinding(shortcuts[command], keys);
      return value === null ? [] : [value];
    };
    // 우클릭 메뉴(기존 편집기 메뉴: 실행 / 포맷 / 잘라내기 · 복사 · 붙여넣기 / Diff). 잘라내기 · 복사 · 붙여넣기는 편집기 기본 항목
    const disposables = [
      editor.addAction({ id: 'varsql.execute', label: t('실행'), keybindings: binding('run'), contextMenuGroupId: '0_varsql', contextMenuOrder: 1, run: () => actionsRef.current.run() }),
      ...(planSupported ? [editor.addAction({ id: 'varsql.explain', label: t('실행계획'), keybindings: binding('explain'), contextMenuGroupId: '0_varsql', contextMenuOrder: 1.5, run: () => actionsRef.current.explain() })] : []),
      editor.addAction({ id: 'varsql.format', label: t('포맷'), keybindings: binding('format'), contextMenuGroupId: '0_varsql', contextMenuOrder: 2, run: () => void actionsRef.current.format() }),
      // F11 은 설정과 관계없이 항상 실행한다(브라우저의 전체 화면은 사용자 메인에서 막는다)
      editor.addAction({ id: 'varsql.executeF11', label: `${t('실행')} (F11)`, keybindings: [monaco.KeyCode.F11], run: () => actionsRef.current.run() }),
      editor.addAction({ id: 'varsql.diff', label: 'Diff', contextMenuGroupId: '0_varsql', contextMenuOrder: 3, run: () => actionsRef.current.openDiff() }),
      editor.addAction({ id: 'varsql.board', label: t('게시판에 추가'), contextMenuGroupId: '0_varsql', contextMenuOrder: 4, run: () => actionsRef.current.addToBoard() }),
      editor.addAction({ id: 'varsql.cancel', label: shortcutCommandLabel('cancel'), keybindings: binding('cancel'), run: () => void actionsRef.current.cancel() }),
      editor.addAction({ id: 'varsql.save', label: t('저장'), keybindings: binding('save'), run: () => void actionsRef.current.save() }),
      editor.addAction({ id: 'varsql.saveAll', label: t('모두 저장'), keybindings: binding('saveAll'), run: () => void actionsRef.current.saveAll() }),
    ];
    return () => disposables.forEach((item) => item.dispose());
  }, [mountedEditor, shortcuts, planSupported]);

  // Ctrl(⌘) + 클릭 : 가리킨 이름이 보고 있는 스키마의 테이블 / 뷰이면 메타 정보 패널에 보여 준다. Ctrl 을 누른 채 올리면 밑줄로 알린다
  const selectObject = useWorkspace((state) => state.selectObject);
  useEffect(() => {
    const editor = mountedEditor;
    if (!editor) return undefined;
    const marks = editor.createDecorationsCollection();
    let sequence = 0;
    const clear = () => {
      sequence += 1;
      marks.clear();
    };
    type MouseInfo = Parameters<Parameters<typeof editor.onMouseMove>[0]>[0];
    /** Ctrl 을 누른 채 글자 위에 있을 때만 그 위치 */
    const pointed = (info: MouseInfo) => ((info.event.ctrlKey || info.event.metaKey) && info.target.type === monaco.editor.MouseTargetType.CONTENT_TEXT ? info.target.position : null);
    const find = (position: { lineNumber: number; column: number }) => {
      const model = editor.getModel();
      return model ? findObjectAt(conuid, model.getLineContent(position.lineNumber), position.column) : Promise.resolve(null);
    };
    const disposables = [
      editor.onMouseMove((info) => {
        const position = pointed(info);
        if (!position) {
          clear();
          return;
        }
        sequence += 1;
        const mine = sequence;
        void find(position).then((found) => {
          if (mine !== sequence) return;
          marks.set(found ? [{ range: new monaco.Range(position.lineNumber, found.startColumn, position.lineNumber, found.endColumn), options: { inlineClassName: 'varsql-object-link' } }] : []);
        });
      }),
      editor.onMouseDown((info) => {
        const position = pointed(info);
        if (!position || !info.event.leftButton) return;
        void find(position).then((found) => found && selectObject({ objectType: found.object.type, name: found.object.name }));
      }),
      editor.onKeyUp((event) => {
        if (!event.ctrlKey && !event.metaKey) clear();
      }),
      editor.onMouseLeave(clear),
    ];
    return () => {
      disposables.forEach((item) => item.dispose());
      marks.clear();
    };
  }, [mountedEditor, conuid, selectObject]);

  const onMount: OnMount = (editor) => {
    editorRef.current = editor;
    // 명령과 단축키는 위의 effect 가 등록한다
    setMountedEditor(editor);
    editor.onDidChangeCursorPosition((event) => {
      if (activeIdRef.current) tabStore.getState().setCursor(activeIdRef.current, { lineNumber: event.position.lineNumber, column: event.position.column });
    });
    placeInitialCursor(editor);
    editor.focus();
    setEditorInsert((text) => {
      const selection = editor.getSelection();
      if (!selection) return;
      editor.executeEdits('insert', [{ range: selection, text, forceMoveMarkers: true }]);
      editor.focus();
    });
  };

  useEffect(() => () => setEditorInsert(null), [setEditorInsert]);

  // 편집기 왼쪽 세로 줄의 항목. 새 기능은 여기에 { id, label, icon, render } 를 더한다
  const sideItems: SideItem[] = [
    { id: 'file', label: 'File', title: t('SQL 파일 목록'), icon: <FolderOpen />, render: () => <SqlFileListPane conuid={conuid} onRename={renameFromList} /> },
  ];

  // 상단 메뉴 명령(파일 / 편집 / 찾기)
  useEffect(() => {
    setEditorCommand((command) => {
      const editor = editorRef.current;
      switch (command) {
        case 'new':
          setNameDialog({ mode: 'new' });
          break;
        case 'open':
          setSideActive('file');
          break;
        case 'save':
          void actionsRef.current.save();
          break;
        case 'saveAll':
          void actionsRef.current.saveAll();
          break;
        case 'format':
          void actionsRef.current.format();
          break;
        case 'run':
          actionsRef.current.run();
          break;
        case 'undo':
          editor?.focus();
          editor?.trigger('menu', 'undo', null);
          break;
        case 'redo':
          editor?.focus();
          editor?.trigger('menu', 'redo', null);
          break;
        case 'find':
          editor?.focus();
          void editor?.getAction('actions.find')?.run();
          break;
        case 'replace':
          editor?.focus();
          void editor?.getAction('editor.action.startFindReplaceAction')?.run();
          break;
        default:
          break;
      }
    });
    return () => setEditorCommand(null);
  }, [setEditorCommand]);

  /** 파일을 처음 열 때 저장해 둔 커서 위치로 */
  function placeInitialCursor(editor: CodeEditor) {
    const tab = tabStore.getState().tabs.find((item) => item.sqlId === activeIdRef.current);
    if (!tab || positionedRef.current.has(tab.sqlId)) return;
    positionedRef.current.add(tab.sqlId);
    if (tab.initialCursor) {
      editor.setPosition(tab.initialCursor);
      editor.revealPositionInCenter(tab.initialCursor);
    }
  }

  // 결과 영역도 탭을 따라간다
  useEffect(() => {
    setResultKey(activeId);
  }, [activeId, setResultKey]);

  // 탭이 바뀌면(편집기 모델이 바뀐 뒤) 커서 위치와 초점
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !activeId) return;
    placeInitialCursor(editor);
    editor.focus();
    // placeInitialCursor 는 ref 만 읽는다
  }, [activeId]);

  useEffect(() => {
    if (!activeId) editorRef.current = null;
  }, [activeId]);

  // 저장하지 않은 파일이 있으면 창을 닫을 때 묻는다
  useEffect(() => {
    if (!anyDirty) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [anyDirty]);

  // 오류 줄 표시
  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    const target = activeIdRef.current ? lastRunRef.current.get(activeIdRef.current) : undefined;
    const line = error?.statementIndex != null && target ? errorLineOf(target, error.statementIndex) : undefined;
    if (error && line && line > 0 && line <= model.getLineCount()) {
      monaco.editor.setModelMarkers(model, MARKER_OWNER, [{
        severity: monaco.MarkerSeverity.Error,
        message: error.message,
        startLineNumber: line,
        startColumn: 1,
        endLineNumber: line,
        endColumn: model.getLineMaxColumn(line),
      }]);
      editorRef.current?.revealLineInCenter(line);
    } else {
      monaco.editor.setModelMarkers(model, MARKER_OWNER, []);
    }
  }, [error, activeId]);

  const noFile = !activeTab;

  return (
    <div
      className="flex h-full flex-col"
      style={{ height: panel.height }}
      onKeyDown={(event) => {
        // 편집기 밖(탭, 도구 막대)에 초점이 있어도 브라우저 저장 대신 파일 저장(단축키는 설정 > 단축키 설정)
        if (matchesShortcut(event.nativeEvent, shortcuts.saveAll)) {
          event.preventDefault();
          void saveAll();
        } else if (matchesShortcut(event.nativeEvent, shortcuts.save)) {
          event.preventDefault();
          void save();
        } else if (executing && matchesShortcut(event.nativeEvent, shortcuts.cancel)) {
          event.preventDefault();
          void cancel();
        }
      }}
    >
      {/* 기존 SQL 툴바 순서: 실행 | 새 파일 · 저장 · 모두 저장 | 실행 취소 · 다시 실행 · 줄바꿈 · 미니맵 · 텍스트 변환 | 포맷 · 보내기 … 파라미터(오른쪽 끝) */}
      <div ref={toolbarRef} className="flex h-8 shrink-0 items-center gap-0.5 overflow-x-auto border-b px-1" role="toolbar" aria-label={t('SQL 도구')}>
        <Button size="sm" onClick={run} disabled={executing || noFile} title={withShortcut(t('실행'), shortcuts.run)}>
          <Play />
          {t('실행')}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void cancel()} disabled={!executing} title={withShortcut(t('실행 중인 SQL 취소'), shortcuts.cancel)} aria-label={t('실행 중인 SQL 취소')}>
          <Square />
        </Button>
        {planSupported && (
          <Button size="sm" variant="ghost" onClick={explain} disabled={planLoading || noFile} title={withShortcut(t('실행계획'), shortcuts.explain)} aria-label={t('실행계획')}>
            <ListTree />
          </Button>
        )}
        <ToolbarDivider />
        <Button size="sm" variant="ghost" onClick={() => setNameDialog({ mode: 'new' })} title={t('새 SQL 파일')} aria-label={t('새 SQL 파일')}>
          <FilePlus />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void save()} disabled={noFile} title={withShortcut(t('저장'), shortcuts.save)} aria-label={t('저장')}>
          <Save />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void saveAll()} disabled={!anyDirty} title={withShortcut(t('모두 저장'), shortcuts.saveAll)} aria-label={t('모두 저장')}>
          <SaveAll />
        </Button>
        <ToolbarDivider />
        <Button size="sm" variant="ghost" onClick={() => editorAction('undo')} disabled={noFile} title={t('실행 취소 (Ctrl+Z)')} aria-label={t('실행 취소')}>
          <Undo2 />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => editorAction('redo')} disabled={noFile} title={t('다시 실행 (Ctrl+Y)')} aria-label={t('다시 실행')}>
          <Redo2 />
        </Button>
        <Button size="sm" variant={wordWrap ? 'secondary' : 'ghost'} onClick={() => setWordWrap((value) => !value)} disabled={noFile} title={t('자동 줄바꿈')} aria-label={t('자동 줄바꿈')} aria-pressed={wordWrap}>
          <WrapText />
        </Button>
        <Button size="sm" variant={minimap ? 'secondary' : 'ghost'} onClick={() => setMinimap((value) => !value)} disabled={noFile} title={t('미니맵')} aria-label={t('미니맵')} aria-pressed={minimap}>
          <MapIcon />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={noFile}
          onClick={() => {
            const editor = editorRef.current;
            const selection = editor?.getSelection();
            setConvertSource(editor && selection ? editor.getModel()?.getValueInRange(selection) ?? '' : '');
          }}
          title={t('텍스트 변환: 선택한 텍스트를 템플릿으로 바꾸기(IN 목록, 문자열 배열 등)')}
          aria-label={t('텍스트 변환')}
        >
          <Replace />
        </Button>
        <ToolbarDivider />
        <Button size="sm" variant="ghost" onClick={() => void format()} disabled={noFile} title={withShortcut(t('포맷'), shortcuts.format)} aria-label={t('포맷')}>
          <AlignLeft />
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={noFile}
          onClick={() => {
            const editor = editorRef.current;
            setSendSql(editor ? getExecuteTarget(editor).sql.trim() : '');
          }}
          title={t('SQL 을 쪽지로 보내기')}
          aria-label={t('보내기')}
        >
          <Send />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setSqlHelpOpen(true)} title={t('동적 SQL 도움말: #{이름}, {{if 조건}} 쓰는 법')} aria-label={t('동적 SQL 도움말')}>
          <CircleHelp />
        </Button>
        <Button
          size="sm"
          variant={paramOpen ? 'secondary' : 'outline'}
          className="ml-auto shrink-0"
          onClick={() => setParamOpen((value) => !value)}
          disabled={noFile}
          title={t('SQL 파라미터: #{이름} 과 {{if 조건}} 변수에 넣을 값')}
          aria-pressed={paramOpen}
        >
          <Braces />
          {t('파라미터')}
        </Button>
      </div>
      {/* 기존 화면과 같이 파일 탭 왼쪽에 LIMIT 선택 */}
      <div className="flex min-w-0 shrink-0 items-stretch">
        <label className="flex shrink-0 items-center gap-1 border-r border-b px-1.5 text-[11px] font-medium text-muted-foreground">
          LIMIT
          <select
            aria-label={t('조회 건수 제한(LIMIT)')}
            className="h-6 rounded border border-input bg-background px-1 text-xs text-foreground"
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
          >
            {limitOptions(limitSelectRow).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <div className="min-w-0 flex-1">
          <SqlFileTabs onClose={closeTab} onCloseOthers={closeOthers} onCloseAll={closeAll} onRename={openRename} onMove={moveTab} />
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1">
        {executing && <ExecutingOverlay onCancel={() => void cancel()} />}
        <SideBar items={sideItems} active={sideActive} onChange={setSideActive} />
        <div className="min-w-0 flex-1">
          {activeTab
            ? (
                <Editor
                  // monaco-component: 우클릭 메뉴(섀도 DOM)가 테마 색 변수를 물려받게 한다(없으면 메뉴 바탕이 투명하다)
                  className={MONACO_CONTAINER_CLASS}
                  path={sqlModelPath(conuid, activeTab.sqlId)}
                  defaultLanguage="sql"
                  defaultValue={activeTab.content}
                  theme={dark ? 'vs-dark' : 'vs'}
                  onMount={onMount}
                  onChange={(value) => {
                    if (activeIdRef.current) tabStore.getState().setContent(activeIdRef.current, value ?? '');
                  }}
                  options={{ ...toMonacoOptions(editorSettings), minimap: { enabled: minimap }, scrollbar: EDITOR_SCROLLBAR, automaticLayout: true, scrollBeyondLastLine: false, quickSuggestions: { other: true, comments: false, strings: false }, suggestOnTriggerCharacters: true, fixedOverflowWidgets: true, overflowWidgetsDomNode: monacoOverflowNode(), wordWrap: wordWrap ? 'on' : 'off' }}
                />
              )
            : (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-sm text-muted-foreground">
                  {tabStatus === 'loading' && <p>{t('SQL 파일을 불러오는 중…')}</p>}
                  {tabStatus === 'error' && <p role="alert" className="text-destructive">{tabError}</p>}
                  {tabStatus === 'ready' && (
                    <>
                      <p>{t('열린 SQL 파일이 없습니다.')}</p>
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => setNameDialog({ mode: 'new' })}>
                          <FilePlus />
                          {t('새 SQL 파일')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setSideActive('file')}>
                          <FolderOpen />
                          {t('파일 목록')}
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              )}
        </div>
        {activeTab && paramOpen && <SqlParamPanel rows={activeTab.params} onChange={(rows) => tabStore.getState().setParams(activeTab.sqlId, rows)} />}
      </div>
      {aiDiff && (
        <AiSqlDiffDialog
          original={aiDiff.original}
          modified={aiDiff.message.sql ?? ''}
          onClose={() => setAiDiff(null)}
          onApply={() => {
            aiReplaceAll(aiDiff.message);
            setAiDiff(null);
          }}
        />
      )}
      <SqlFileNameDialog
        mode={nameDialog?.mode ?? null}
        initialTitle={nameDialog?.mode === 'rename' ? nameDialog.title : ''}
        onClose={() => setNameDialog(null)}
        focusAfterSave={() => {
          if (nameDialog?.mode !== 'new' || !editorRef.current) return false;
          editorRef.current.focus();
          return true;
        }}
        onSubmit={async (title) => {
          if (nameDialog?.mode === 'rename') {
            await tabStore.getState().rename(nameDialog.sqlId, title);
            toast.success(t('이름을 바꿨습니다.'));
          } else {
            await tabStore.getState().createFile(title);
          }
        }}
      />
      {convertSource !== null && (
        <ConvertTextDialog
          conuid={conuid}
          open
          initialText={convertSource}
          onClose={() => setConvertSource(null)}
          onInsert={(text) => {
            const editor = editorRef.current;
            const selection = editor?.getSelection();
            if (editor && selection) {
              editor.executeEdits('convert-text', [{ range: selection, text, forceMoveMarkers: true }]);
              editor.focus();
            }
            setConvertSource(null);
          }}
        />
      )}
      <TemplateHelpDialog open={sqlHelpOpen} topic="sql" onClose={() => setSqlHelpOpen(false)} />
      <SendNoteDialog
        open={sendSql != null}
        initialContent={sendSql ?? ''}
        onClose={() => setSendSql(null)}
      />
    </div>
  );
}
