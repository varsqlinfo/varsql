import type { GridFieldOption } from '@daracl/grid-react';
import type { LayoutConfigInput } from '@daracl/layout';
import type { ComponentRegistry, PanelComponentProps } from '@daracl/layout/react';
import type { ResultColumn } from '../apis';
import { DaraGrid } from '@daracl/grid-react';
import { DaraclLayout } from '@daracl/layout/react';
import { ChevronLeft, ChevronRight, Eye, PanelLeft, PanelRight, PanelTop } from 'lucide-react';
import { createContext, use, useEffect, useMemo, useRef, useState } from 'react';
import { GRID_SEARCH, WORKSPACE_GRID_BODY, WORKSPACE_GRID_STYLE } from '@/common/components/grid/gridSearch';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { canPreview, ValuePreviewDialog } from './ValuePreviewDialog';

import '@daracl/layout/style.css';

type Row = Record<string, unknown>;

/** 목록 그리드 위치(기존 detailView 의 top-bottom / left-right / right) */
type LayoutMode = 'top' | 'left' | 'right';

/** 목록 그리드가 알려 주는 행(누르면 rowIndex, 화살표 키면 moveRow) */
interface PickInfo { item?: Row; rowIndex?: number; moveRow?: number }

const LAYOUT_KEY = 'varsql.rowDetail.layout';

interface RowDetailDialogProps {
  columns: ResultColumn[];
  /** 목록 그리드 열(결과 그리드와 같은 열). 없으면 목록 없이 상세만 보여 준다 */
  fields?: GridFieldOption[];
  rows: Row[];
  /** 처음 볼 행 */
  index: number;
  onClose: () => void;
}

/** 패널(목록 / 상세)이 함께 쓰는 값. 레이아웃이 패널을 따로 그리므로 context 로 넘긴다 */
interface DetailState {
  columns: ResultColumn[];
  fields: GridFieldOption[];
  rows: Row[];
  /** 지금 보는 행 */
  row: Row;
  pick: (info: PickInfo | undefined) => void;
}

const DetailContext = createContext<DetailState | null>(null);

/** 값 표시(객체는 JSON, null 은 표시만) */
function displayValue(value: unknown): string {
  if (value === null || value === undefined) return '(null)';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function readLayout(): LayoutMode {
  try {
    const saved = localStorage.getItem(LAYOUT_KEY);
    return saved === 'left' || saved === 'right' ? saved : 'top';
  } catch {
    return 'top';
  }
}

/** 목록 3 : 상세 7 배치(기존 detailView 와 같은 비율). 분할선을 끌어 크기를 바꿀 수 있다 */
function layoutOf(mode: LayoutMode): LayoutConfigInput {
  const list = { type: 'stack' as const, size: 30, children: [{ id: 'rowList', component: 'rowList', title: t('목록'), closable: false }] };
  const detail = { type: 'stack' as const, size: 70, children: [{ id: 'rowValues', component: 'rowValues', title: t('상세'), closable: false }] };
  return { root: { type: mode === 'top' ? 'column' : 'row', children: mode === 'right' ? [detail, list] : [list, detail] } };
}

/** 결과 목록 그리드. 행을 누르거나 화살표 키로 옮기면 그 행을 상세에 보여 준다 */
function RowListPanel({ panel }: PanelComponentProps) {
  const state = use(DetailContext);
  // grid 옵션을 바꾸지 않도록 ref 로 연결한다
  const pickRef = useRef<DetailState['pick']>(() => {});
  pickRef.current = state?.pick ?? (() => {});
  const options = useMemo(() => ({
    selectionMode: 'row' as const,
    search: GRID_SEARCH,
    body: {
      ...WORKSPACE_GRID_BODY,
      cellClick: (info: PickInfo) => pickRef.current(info),
      // 화살표 키로 옮긴 행(기존 keyNavHandler)
      keyNavHandler: (info: PickInfo) => pickRef.current(info),
    },
  }), []);
  if (!state) return null;
  return (
    <div data-testid="row-detail-list" className="h-full">
      <DaraGrid items={state.rows} fields={state.fields} height={Math.max(60, Math.floor(panel.height))} gridStyle={WORKSPACE_GRID_STYLE} options={options} />
    </div>
  );
}

/** 한 행의 컬럼 / 값(세로) */
function RowValuesPanel() {
  const state = use(DetailContext);
  if (!state) return null;
  return <RowValues columns={state.columns} row={state.row} />;
}

/** 상세에서 값 하나에 보여 주는 글자 수. 넘는 부분은 미리보기에서 본다 */
export const DETAIL_VALUE_MAX = 5000;
/** 상세에서 값 하나가 차지하는 줄 수. 넘으면 그 칸 안에서 스크롤한다 */
const DETAIL_VALUE_LINES = 10;

function RowValues({ columns, row }: { columns: ResultColumn[]; row: Row }) {
  // 미리보기로 연 값(긴 글 컬럼)
  const [preview, setPreview] = useState<{ name: string; value: string } | null>(null);
  return (
    <div className="h-full overflow-auto" data-testid="row-detail-values">
      <table className="w-full table-fixed text-xs">
        <thead className="sticky top-0 bg-muted">
          <tr>
            <th scope="col" className="w-48 border-b px-2 py-1.5 text-left font-medium">{t('컬럼')}</th>
            <th scope="col" className="border-b px-2 py-1.5 text-left font-medium">{t('값')}</th>
          </tr>
        </thead>
        <tbody>
          {columns.map((column) => {
            const value = row[column.key];
            const text = displayValue(value);
            // 긴 값은 앞부분만 그린다(통째로 그리면 화면이 느려진다). 전체는 미리보기에서 본다
            const cut = typeof value === 'string' && text.length > DETAIL_VALUE_MAX;
            return (
              <tr key={column.key} className="border-b last:border-b-0 align-top">
                <th scope="row" className="px-2 py-1 text-left font-medium break-all">
                  {column.label}
                  {column.dbType && <span className="ml-1 font-normal text-muted-foreground">{column.dbType}</span>}
                </th>
                <td className={`px-2 py-1 font-mono ${value == null ? 'text-muted-foreground' : ''}`}>
                  {(cut || canPreview(column, value)) && (
                    <Button
                      size="icon"
                      variant="outline"
                      className="float-right ml-2 size-6"
                      aria-label={t('{0} 미리보기', column.label)}
                      title={t('미리보기')}
                      onClick={() => setPreview({ name: column.label, value: String(value) })}
                    >
                      <Eye />
                    </Button>
                  )}
                  {/* 10줄까지만 보이고 넘으면 이 칸 안에서 스크롤한다 */}
                  <div className="overflow-auto leading-5 break-all whitespace-pre-wrap" style={{ maxHeight: `${DETAIL_VALUE_LINES * 1.25}rem` }} data-testid="row-detail-value">
                    {cut ? text.slice(0, DETAIL_VALUE_MAX) : text}
                    {cut && <div className="mt-1 font-sans text-muted-foreground">{`… ${t('(전체 {0}자 가운데 앞 {1}자)', text.length, DETAIL_VALUE_MAX)} ${t('나머지는 미리보기에서 봅니다.')}`}</div>}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {preview && <ValuePreviewDialog name={preview.name} value={preview.value} onClose={() => setPreview(null)} />}
    </div>
  );
}

const PANELS: ComponentRegistry = { rowList: RowListPanel, rowValues: RowValuesPanel };

/** 상세 보기 안의 배치는 고정 구성이다: 탭을 옮기거나 닫지 않고 분할선으로 크기만 바꾼다 */
const LAYOUT_OPTIONS = { settings: { reorderEnabled: false, showMinimizeIcon: false, showTabCloseIcon: false, rootEdgeDropEnabled: false } };

/**
 * 결과 행 상세 보기(기존 database/extension/detailView 팝업).
 * 결과 목록 그리드와 상세를 @daracl/layout 으로 나눠 보여 주고, 목록에서 행을 누르면(또는 화살표 키로 옮기면) 그 행의 컬럼 / 값을 세로로 보여 준다.
 * 목록 위치는 머리줄 오른쪽 버튼으로 위 / 왼쪽 / 오른쪽으로 바꾼다. 값은 10줄까지 보이고 넘으면 칸 안에서 스크롤한다. 5000자를 넘는 값은 앞부분만 보이고 전체는 미리보기에서 본다.
 */
export function RowDetailDialog({ columns, fields, rows, index, onClose }: RowDetailDialogProps) {
  const clamp = (value: number) => Math.min(Math.max(value, 0), Math.max(rows.length - 1, 0));
  const [current, setCurrent] = useState(clamp(index));
  useEffect(() => setCurrent(clamp(index)), [index, rows.length]);
  const [layout, setLayout] = useState<LayoutMode>(readLayout);
  // 목록에서 고른 행(검색 / 정렬로 화면 순서가 달라도 그 행을 그대로 보여 준다)
  const [picked, setPicked] = useState<Row | null>(null);
  useEffect(() => setPicked(null), [index, rows]);
  const row = picked ?? rows[current] ?? {};
  const move = (step: number) => {
    setPicked(null);
    setCurrent((value) => clamp(value + step));
  };
  const hasList = (fields?.length ?? 0) > 0 && rows.length > 0;

  const changeLayout = (mode: LayoutMode) => {
    setLayout(mode);
    try {
      localStorage.setItem(LAYOUT_KEY, mode);
    } catch {
      // 저장하지 못해도 화면은 바뀐다
    }
  };

  const pick = (info: PickInfo | undefined) => {
    if (!info?.item) return;
    const found = rows.indexOf(info.item);
    const viewIndex = info.rowIndex ?? info.moveRow;
    setPicked(info.item);
    if (found >= 0) setCurrent(found);
    else if (viewIndex != null) setCurrent(clamp(viewIndex));
  };
  const state: DetailState = { columns, fields: fields ?? [], rows, row, pick };
  const initialLayout = useMemo(() => layoutOf(layout), [layout]);

  // 대화상자 본문 높이
  const bodyHeight = Math.max(320, Math.round((typeof window === 'undefined' ? 800 : window.innerHeight) * 0.62));

  const layoutButtons: { mode: LayoutMode; label: string; icon: typeof PanelTop }[] = [
    { mode: 'top', label: t('목록을 위에'), icon: PanelTop },
    { mode: 'left', label: t('목록을 왼쪽에'), icon: PanelLeft },
    { mode: 'right', label: t('목록을 오른쪽에'), icon: PanelRight },
  ];

  return (
    <Dialog
      open
      title={t('상세 보기')}
      onClose={onClose}
      className="max-w-5xl"
      headerActions={hasList && (
        <div role="group" aria-label={t('목록 위치')} className="flex items-center gap-0.5">
          {layoutButtons.map((item) => (
            <Button
              key={item.mode}
              size="icon"
              variant={layout === item.mode ? 'default' : 'ghost'}
              onClick={() => changeLayout(item.mode)}
              aria-label={item.label}
              aria-pressed={layout === item.mode}
              title={item.label}
            >
              <item.icon />
            </Button>
          ))}
        </div>
      )}
      footer={(
        <div className="flex w-full items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => move(-1)} disabled={current <= 0} aria-label={t('이전 행')}>
            <ChevronLeft />
            {t('이전')}
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">{`${current + 1} / ${rows.length}`}</span>
          <Button size="sm" variant="outline" onClick={() => move(1)} disabled={current >= rows.length - 1} aria-label={t('다음 행')}>
            {t('다음')}
            <ChevronRight />
          </Button>
          <Button size="sm" className="ml-auto" onClick={onClose}>{t('닫기')}</Button>
        </div>
      )}
    >
      <div style={{ height: bodyHeight }} data-layout-mode={layout}>
        {hasList
          ? (
              <DetailContext value={state}>
                {/* 목록 위치를 바꾸면 그 배치로 다시 만든다 */}
                <DaraclLayout key={layout} className="h-full rounded-md border" initialLayout={initialLayout} components={PANELS} options={LAYOUT_OPTIONS} />
              </DetailContext>
            )
          : <div className="h-full rounded-md border"><RowValues columns={columns} row={row} /></div>}
      </div>
    </Dialog>
  );
}
