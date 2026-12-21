import type { DaraGridHandle } from '@daracl/grid-react';
import type { PanelComponentProps } from 'varsql-layout/react';
import type { ResultColumn, SqlResult } from '../apis';
import type { GridFileType } from '../apis/tools';
import type { SideItem } from '../components/SideBar';
import type { SelectHistoryEntry, SqlLogEntry } from '../store';
import type { MenuEntry } from '@/common/components/ui/menu';
import { DaraGrid } from '@daracl/grid-react';
import { Eraser, History } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { GRID_SEARCH, GRID_SEARCH_OPTIONS } from '@/common/components/grid/gridSearch';
import { ContextMenu } from '@/common/components/ui/menu';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { escapeHtml } from '@/common/utils/html';
import { downloadGrid } from '../apis/tools';
import { readSide, SIDE_KEYS, SideBar, writeSide } from '../components/SideBar';
import { MAX_SELECT_HISTORY, useWorkspace } from '../store';
import { columnInsertText } from '../tools/resultColumnText';
import { RowDetailDialog } from '../tools/RowDetailDialog';

/** 결과 컬럼(GridColumnInfo) → 그리드 field. 헤더 help(▲)에 마우스를 올리면 타입을, 누르면 이름을 편집기에 넣는다 */
export function toGridFields(result: SqlResult) {
  return (result.column ?? []).map((column) => ({
    name: column.key,
    label: column.label,
    width: Math.min(Math.max(column.width ?? 100, 60), 400),
    align: (column.number ? 'right' : 'left') as 'right' | 'left',
    headerHelp: t('<b>{0}</b> {1}<br>누르면 SQL 편집기에 컬럼 이름을 넣습니다.', escapeHtml(column.label), escapeHtml(column.dbType ?? '')),
  }));
}

/** 내려받는 파일 이름(확장자 제외, 기존과 같다) */
const DOWNLOAD_NAME = 'varsql-select-data';

/** 그리드 field 이름(key) → 결과 컬럼 */
export function findColumn(result: SqlResult | undefined, key: string | undefined): ResultColumn | undefined {
  return key ? result?.column?.find((column) => column.key === key) : undefined;
}

/** 컬럼 정보 탭 그리드 */
const COLUMN_FIELDS = [
  { name: 'no', label: '#', width: 44, align: 'right' as const },
  { name: 'label', label: t('컬럼'), width: 220 },
  { name: 'dbType', label: t('DB 타입'), width: 140 },
  { name: 'type', label: t('분류'), width: 100 },
];

/** 로그 시각(HH:mm:ss.SSS) */
export function logTime(time: number): string {
  const date = new Date(time);
  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

type ResultTab = 'data' | 'column' | 'log';

interface SelectHistoryPaneProps {
  entries: SelectHistoryEntry[];
  /** 지금 보고 있는 결과 */
  activeResult: SqlResult | undefined;
  onSelect: (id: number) => void;
  onClear: () => void;
}

/** 조회 이력(결과 패널 오른쪽 세로 줄의 이력). 누르면 그때의 결과를 다시 보여 준다 */
function SelectHistoryPane({ entries, activeResult, onSelect, onClear }: SelectHistoryPaneProps) {
  return (
    <aside aria-label={t('조회 이력')} className="flex w-56 shrink-0 flex-col border-l text-xs">
      <div className="flex h-6 shrink-0 items-center border-b px-2 text-[11px] text-muted-foreground">
        {t('최근 조회 {0}건(최대 {1}건)', entries.length, MAX_SELECT_HISTORY)}
        {entries.length > 0 && (
          <button type="button" className="ml-auto rounded p-0.5 hover:bg-accent hover:text-foreground" title={t('이력 지우기')} aria-label={t('이력 지우기')} onClick={onClear}>
            <Eraser className="size-3.5" />
          </button>
        )}
      </div>
      <ol className="min-h-0 flex-1 overflow-auto" data-testid="select-history">
        {entries.map((entry) => (
          <li key={entry.id} className="border-b border-border/60">
            <button
              type="button"
              aria-current={entry.result === activeResult}
              title={entry.sql}
              className={cn('flex w-full flex-col gap-0.5 px-2 py-1 text-left hover:bg-accent', entry.result === activeResult && 'bg-accent')}
              onClick={() => onSelect(entry.id)}
            >
              <span className="text-[11px] text-muted-foreground">
                {logTime(entry.time).slice(0, 8)}
                {' · '}
                {t('{0}건', entry.result.resultCnt ?? entry.result.data?.length ?? 0)}
                {entry.seq ? t(' · {0}번째 문장', entry.seq) : ''}
              </span>
              <span className="line-clamp-2 font-mono break-all">{entry.sql}</span>
            </button>
          </li>
        ))}
        {entries.length === 0 && <li className="px-2 py-3 text-muted-foreground">{t('조회 이력이 없습니다.')}</li>}
      </ol>
    </aside>
  );
}

type GridRow = Record<string, unknown>;
type GridCellInfo = { item?: GridRow; rowIndex?: number; field?: { name?: string } };
/** 우클릭 메뉴 상태(어느 그리드, 누른 행) */
interface ResultMenuState {
  x: number;
  y: number;
  grid: 'data' | 'column';
  /** 누른 행의 화면 순번(검색 / 정렬 반영) */
  rowIndex?: number;
}

/** 클립보드 복사(실패하면 알림) */
function copyText(text: string) {
  navigator.clipboard.writeText(text)
    .then(() => toast.success(t('복사했습니다.')))
    .catch(() => toast.error(t('클립보드에 복사하지 못했습니다.')));
}
const RESULT_TABS: { id: ResultTab; label: string }[] = [
  { id: 'data', label: t('결과') },
  { id: 'column', label: t('컬럼') },
  { id: 'log', label: t('로그') },
];

/** 실행 로그(최근 것이 위) */
function SqlLogList({ logs }: { logs: SqlLogEntry[] }) {
  if (logs.length === 0) return <p className="m-2 text-xs text-muted-foreground">{t('실행 로그가 없습니다.')}</p>;
  return (
    <ol className="h-full overflow-auto px-2 py-1 font-mono text-xs" data-testid="sql-log" aria-label={t('SQL 실행 로그')}>
      {logs.map((log) => (
        <li key={log.id} className={cn('border-b border-border/60 py-1', !log.ok && 'text-destructive')}>
          <span className="mr-2 text-muted-foreground">{logTime(log.time)}</span>
          <span className={cn('mr-2 rounded px-1', log.ok ? 'bg-muted text-foreground' : 'bg-destructive/10')}>{log.ok ? t('성공') : t('실패')}</span>
          <span className="whitespace-pre-wrap break-all">{log.message}</span>
          {log.sql && <pre className="mt-0.5 whitespace-pre-wrap break-all text-muted-foreground">{log.sql}</pre>}
        </li>
      ))}
    </ol>
  );
}

/** 결과 요약 문구 */
export function resultSummary(result: SqlResult): string {
  // delay 는 초 단위(SQLServiceImpl: (끝 - 시작) / 1000)
  const delay = result.delay != null ? t(' ({0}초)', result.delay) : '';
  if (result.column && result.column.length > 0) return t('{0}건{1}', result.resultCnt ?? result.data?.length ?? 0, delay);
  // 변경 문장의 resultMessage 는 백엔드가 "N SECOND : 메시지" 형식으로 시간을 넣어 준다
  return result.resultMessage ?? t('{0}건 처리{1}', result.resultCnt ?? 0, delay);
}

/** SQL 실행 결과(문장별 탭 + 그리드) */
export function SqlResultPanel({ panel }: PanelComponentProps) {
  const results = useWorkspace((state) => state.results);
  const activeResult = useWorkspace((state) => state.activeResult);
  const setActiveResult = useWorkspace((state) => state.setActiveResult);
  const error = useWorkspace((state) => state.error);
  const executing = useWorkspace((state) => state.executing);
  const conuid = useWorkspace((state) => state.conuid);
  const logs = useWorkspace((state) => state.logs);
  const runSeq = useWorkspace((state) => state.runSeq);
  const clearLogs = useWorkspace((state) => state.clearLogs);
  const editorInsert = useWorkspace((state) => state.editorInsert);
  const [tab, setTab] = useState<ResultTab>('data');
  const selectHistory = useWorkspace((state) => state.selectHistory);
  const showSelectHistory = useWorkspace((state) => state.showSelectHistory);
  const clearSelectHistory = useWorkspace((state) => state.clearSelectHistory);
  // 결과 오른쪽 세로 줄에서 펴 둔 항목(없으면 null)
  const [sideActive, setSideActiveState] = useState(() => readSide(SIDE_KEYS.result));
  const setSideActive = (id: string | null) => {
    writeSide(SIDE_KEYS.result, id);
    setSideActiveState(id);
  };
  // 이력을 고를 때마다 그리드를 새로 만든다(컬럼이 다르다)
  const [historySeq, setHistorySeq] = useState(0);

  const current = results[Math.min(activeResult, results.length - 1)];
  const fields = useMemo(() => (current ? toGridFields(current) : []), [current]);
  const height = Math.max(80, Math.floor(panel.height) - 30);

  // 실행이 끝나면: 오류나 메시지 결과는 로그 탭, 조회 결과는 결과 탭(기존 화면과 같게)
  useEffect(() => {
    if (runSeq === 0) return;
    // 결과 / 오류는 runSeq 보다 먼저 바뀌므로 이 렌더의 값이 마지막 실행 결과다
    const hasGrid = results.some((result) => (result.column?.length ?? 0) > 0);
    setTab(error || (!hasGrid && results.length > 0) ? 'log' : 'data');
  }, [runSeq]);

  const insertColumn = (column: ResultColumn | undefined) => {
    if (!column) return;
    if (!editorInsert) {
      toast.info(t('SQL 편집기를 먼저 여세요.'));
      return;
    }
    editorInsert(column.label);
  };
  /** 편집기에 문자열 넣기 */
  const insertText = (text: string) => {
    if (!text) return;
    if (!editorInsert) {
      toast.info(t('SQL 편집기를 먼저 여세요.'));
      return;
    }
    editorInsert(text);
  };

  // 우클릭 메뉴(기존 initResultDataContentMenu): 복사 / 컬럼명 / 상세 보기 / 다운로드
  const dataGridRef = useRef<DaraGridHandle>(null);
  const columnGridRef = useRef<DaraGridHandle>(null);
  const [menu, setMenu] = useState<ResultMenuState | null>(null);
  const [detail, setDetail] = useState<{ index: number; rows: GridRow[] } | null>(null);
  // 그리드 자체 메뉴 틀(빈 목록)은 CSS(.dg-contextmenu:empty)로 숨긴다
  const openMenuRef = useRef((state: ResultMenuState) => setMenu(state));
  const contextMenuOptions = (grid: ResultMenuState['grid']) => ({
    items: [],
    beforeActivate: (info: GridCellInfo, ctx?: { evt?: MouseEvent }) => {
      const evt = ctx?.evt ?? (info as unknown as { evt?: MouseEvent }).evt;
      if (!evt) return;
      openMenuRef.current({ x: evt.clientX, y: evt.clientY, grid, rowIndex: info?.item ? info.rowIndex : undefined });
    },
  });

  /** 선택한 영역의 컬럼(과 행 값) */
  const selectionInfo = () => {
    const selection = dataGridRef.current?.grid?.getSelection() as { header?: { name?: string }[]; data?: GridRow[] } | undefined;
    const columns = (selection?.header ?? []).map((field) => findColumn(current, field.name)).filter((column): column is ResultColumn => !!column);
    return { columns, rows: selection?.data ?? [] };
  };

  /**
   * 내려받기. 전체 Excel / CSV / JSON 은 그리드 자체 내보내기(브라우저에서 만든다).
   * 그리드에 없는 것(XML, 선택한 셀의 컬럼만 내보내기)은 서버(/sql/grid-download)가 만든다.
   */
  const download = (type: GridFileType, selectedOnly: boolean) => {
    if (!current) return;
    const grid = dataGridRef.current?.grid;
    if (!selectedOnly && grid && type !== 'XML') {
      const fileName = DOWNLOAD_NAME;
      const done = type === 'EXCEL'
        ? grid.exportExcel({ fileName, sheetName: 'data' })
        : type === 'CSV'
          ? grid.exportCsv({ fileName, bom: true })
          : grid.exportJson({ fileName });
      done.then(() => toast.success(t('{0} 을 내려받았습니다.', fileName))).catch((e: Error) => toast.error(e.message));
      return;
    }
    let column = current.column ?? [];
    let rows: unknown[] = current.data ?? [];
    if (selectedOnly) {
      const selected = selectionInfo();
      if (selected.columns.length === 0) {
        toast.info(t('내려받을 영역을 먼저 선택하세요.'));
        return;
      }
      column = selected.columns;
      rows = selected.rows;
    }
    downloadGrid(conuid, type, column, rows, DOWNLOAD_NAME)
      .then((name) => toast.success(t('{0} 을 내려받았습니다.', name)))
      .catch((e: Error) => toast.error(e.message));
  };

  const menuItems = (state: ResultMenuState): MenuEntry[] => {
    if (state.grid === 'column') return [{ label: 'Copy', onSelect: () => columnGridRef.current?.grid?.copyData() }];
    const hasSelection = selectionInfo().columns.length > 0;
    const rowIndex = state.rowIndex ?? -1;
    const fileTypes: GridFileType[] = ['EXCEL', 'CSV', 'XML', 'JSON'];
    return [
      { label: 'Copy', shortcut: 'Ctrl+C', onSelect: () => dataGridRef.current?.grid?.copyData() },
      { label: '', divider: true },
      {
        label: t('컬럼명'),
        disabled: !hasSelection,
        children: [
          { label: t('컬럼명 복사'), onSelect: () => copyText(selectionInfo().columns.map((column) => column.label).join('\t')) },
          { label: t('컬럼명 추가'), onSelect: () => insertText(columnInsertText(selectionInfo().columns)) },
          {
            label: t('컬럼명 & 값 추가'),
            onSelect: () => {
              const selected = selectionInfo();
              insertText(columnInsertText(selected.columns, selected.rows));
            },
          },
        ],
      },
      { label: '', divider: true },
      {
        label: t('상세 보기'),
        disabled: rowIndex < 0,
        // 화면에 보이는 행(검색 / 정렬 반영) 기준으로 이전 / 다음
        onSelect: () => setDetail({ index: rowIndex, rows: (dataGridRef.current?.grid?.getItems() as GridRow[] | undefined) ?? current?.data ?? [] }),
      },
      {
        label: t('다운로드'),
        // 기존은 하위 메뉴의 "선택 데이터" 체크박스로 골랐다. 여기서는 전체 / 선택을 한 단계로 나눈다
        children: [
          { label: t('전체 내려받기'), children: fileTypes.map((type) => ({ label: type, onSelect: () => download(type, false) })) },
          { label: t('선택 내려받기'), disabled: !hasSelection, children: fileTypes.map((type) => ({ label: type, onSelect: () => download(type, true) })) },
        ],
      },
    ];
  };
  // 그리드 옵션은 고정하고(다시 만들지 않게) 콜백은 ref 로 최신 값을 쓴다
  const insertRef = useRef({ current, insertColumn });
  insertRef.current = { current, insertColumn };
  const dataOptions = useMemo(() => ({
    // 결과 검색(머리글 검색 아이콘 / Ctrl+F)
    search: GRID_SEARCH,
    // 셀 범위 선택(끌기 / Shift / Ctrl). 선택 내려받기 / 컬럼명 메뉴가 이 영역을 쓴다(기존 pubGrid 선택)
    selectionMode: 'multiCell' as const,
    contextMenu: contextMenuOptions('data'),
    header: { help: { enabled: true, showDelay: 300, click: (info: { field?: { name?: string } }) => insertRef.current.insertColumn(findColumn(insertRef.current.current, info?.field?.name)) } },
  }), []);
  const columnOptions = useMemo(() => ({ ...GRID_SEARCH_OPTIONS, contextMenu: contextMenuOptions('column') }), []);
  // 결과 셀 두 번 누르면 값을 편집기에(기존 bodyOptions.cellDblClick)
  const insertTextRef = useRef(insertText);
  insertTextRef.current = insertText;
  const onDataDblClick = useMemo(() => (info: GridCellInfo) => {
    const value = info?.field?.name && info.item ? info.item[info.field.name] : undefined;
    if (value === null || value === undefined) return;
    insertTextRef.current(typeof value === 'object' ? JSON.stringify(value) : String(value));
  }, []);
  const onColumnDblClick = useMemo(() => (info: { item?: Record<string, unknown> }) => insertRef.current.insertColumn(info?.item as ResultColumn | undefined), []);

  // 결과 오른쪽 세로 줄의 항목. 새 기능은 여기에 { id, label, icon, render } 를 더한다
  const sideItems: SideItem[] = [
    {
      id: 'history',
      label: t('이력'),
      title: t('조회 이력'),
      icon: <History />,
      render: () => (
        <SelectHistoryPane
          entries={selectHistory}
          activeResult={current}
          onClear={clearSelectHistory}
          onSelect={(id) => {
            showSelectHistory(id);
            setHistorySeq((value) => value + 1);
            // 보고 있던 탭(결과 / 컬럼)에 그 이력의 내용을 보여 준다. 로그 탭은 이력과 상관없으니 결과 탭으로
            setTab((value) => (value === 'log' ? 'data' : value));
          }}
        />
      ),
    },
  ];

  let body;
  if (tab === 'log') {
    body = <SqlLogList logs={logs} />;
  } else if (tab === 'column') {
    body = current?.column?.length
      ? (
          <DaraGrid
            ref={columnGridRef}
            key={`column-${activeResult}-${results.length}-${historySeq}`}
            items={current.column as unknown as Record<string, unknown>[]}
            fields={COLUMN_FIELDS}
            height={height}
            options={columnOptions}
            onCellDblClick={onColumnDblClick}
          />
        )
      : <p className="m-2 text-xs text-muted-foreground">{t('조회 결과의 컬럼 정보가 여기에 나옵니다. 컬럼을 두 번 누르면 SQL 편집기에 이름을 넣습니다.')}</p>;
  } else if (error) {
    body = (
      <pre role="alert" className="m-2 whitespace-pre-wrap text-xs text-destructive" data-testid="sql-error">
        {error.statementIndex != null ? t('[{0}번째 문장] ', error.statementIndex + 1) : ''}
        {error.message}
      </pre>
    );
  } else if (!current) {
    body = <p className="m-2 text-xs text-muted-foreground">{executing ? t('실행 중…') : t('SQL 을 실행하세요.')}</p>;
  } else if (fields.length > 0) {
    body = (
      <DaraGrid
        ref={dataGridRef}
        key={`${activeResult}-${results.length}-${historySeq}`}
        items={current.data ?? []}
        fields={fields}
        height={height}
        options={dataOptions}
        onCellDblClick={onDataDblClick}
      />
    );
  } else {
    body = <p className="m-2 text-xs">{resultSummary(current)}</p>;
  }

  return (
    <div className="flex h-full flex-col" style={{ height: panel.height }}>
      <div className="flex h-7 shrink-0 items-center gap-1 overflow-x-auto border-b px-1 text-xs" data-testid="result-tabs">
        <div role="tablist" aria-label={t('결과 보기')} className="mr-1 flex shrink-0 items-center gap-0.5 border-r pr-1">
          {RESULT_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={cn('rounded px-2 py-0.5 hover:bg-accent', tab === item.id && 'bg-primary text-primary-foreground hover:bg-primary')}
              onClick={() => setTab(item.id)}
            >
              {item.label}
              {item.id === 'log' && logs.some((log) => !log.ok) && tab !== 'log' && <span className="ml-1 inline-block size-1.5 rounded-full bg-destructive align-middle" aria-label={t('실패 있음')} />}
            </button>
          ))}
        </div>
        {tab !== 'log' && results.map((result, index) => (
          <button
            // 결과는 실행할 때마다 통째로 바뀌므로 순번이 식별자다
            key={index}
            type="button"
            className={cn('rounded px-2 py-0.5 hover:bg-accent', index === activeResult && 'bg-accent font-medium')}
            onClick={() => setActiveResult(index)}
          >
            {t('결과 {0}: {1}', index + 1, resultSummary(result))}
          </button>
        ))}
        {tab === 'log' && logs.length > 0 && (
          <button type="button" className="ml-auto flex shrink-0 items-center gap-1 rounded px-2 py-0.5 hover:bg-accent" onClick={clearLogs}>
            <Eraser className="size-3.5" />
            {t('로그 지우기')}
          </button>
        )}
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">{body}</div>
        {/* 이력은 오른쪽 끝: 버튼 줄이 맨 오른쪽, 목록은 그 왼쪽 */}
        <SideBar side="right" items={sideItems} active={sideActive} onChange={setSideActive} />
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} label={t('결과 메뉴')} items={menuItems(menu)} onClose={() => setMenu(null)} />}
      {detail && current && <RowDetailDialog columns={current.column ?? []} rows={detail.rows} index={detail.index} onClose={() => setDetail(null)} />}
    </div>
  );
}
