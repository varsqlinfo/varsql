import type { DaraGridHandle, DaraGridOptions } from '@daracl/grid-react';
import { DaraGrid } from '@daracl/grid-react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useMemo, useRef } from 'react';
import { GRID_SEARCH } from '@/common/components/grid/gridSearch';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';

export interface TransferItem {
  id: string;
  label: string;
  /** 추가 컬럼 값(설명 등) */
  [key: string]: unknown;
}

/** 그리드 컬럼(없으면 label 한 칸) */
export interface TransferColumn {
  name: string;
  label: string;
  width?: number;
  /** 대상 그리드에서 고칠 수 있는 칸 */
  editable?: boolean;
  /** 숫자 칸(고칠 때 숫자 입력) */
  number?: boolean;
}

interface TransferListProps {
  sourceLabel: string;
  targetLabel: string;
  /** 고를 수 있는 항목(이미 대상에 있는 것은 빼고 보여 준다) */
  source: TransferItem[];
  target: TransferItem[];
  onAdd: (ids: string[]) => Promise<void> | void;
  onRemove: (ids: string[]) => Promise<void> | void;
  disabled?: boolean;
  /** 두 그리드의 컬럼 */
  columns?: TransferColumn[];
  /** 대상 그리드 컬럼(없으면 columns) */
  targetColumns?: TransferColumn[];
  /** 있으면 대상 행을 끌기 손잡이(☰)로 옮겨 순서를 바꾼다 */
  onReorder?: (ids: string[]) => void;
  /** 대상 그리드에서 고친 값(editable 칸) */
  onEdit?: (items: TransferItem[]) => void;
  height?: number;
}

/** 그리드 안 버튼 칸 이름 */
const ACTION = '_action';

type Row = Record<string, unknown>;

/** 그리드의 현재 행(순서, 고친 값 반영) */
function gridRows(handle: DaraGridHandle | null): Row[] {
  return (handle?.grid?.getAllItems() as Row[] | undefined) ?? [];
}

/** 화면용 칸을 뺀 항목 */
function toItem(row: Row): TransferItem {
  const rest = { ...row };
  delete rest[ACTION];
  return { ...rest, id: String(rest.id), label: String(rest.label ?? '') };
}

function toFields(columns: TransferColumn[], editable: boolean) {
  return columns.map((column) => ({
    name: column.name,
    label: column.label,
    width: column.width ?? 160,
    align: column.number ? ('right' as const) : undefined,
    editable: editable && column.editable === true,
    ...(editable && column.editable && column.number ? { editRenderer: { type: 'number' } } : {}),
  }));
}

/**
 * 두 그리드 사이로 옮기기(기존 pubMultiselect 를 @daracl/grid 로).
 * - 왼쪽 행의 [추가] / 두 번 누르기 → 오른쪽, 오른쪽 행의 [삭제] → 빼기
 * - 두 그리드 모두 그리드 검색(머리글 검색 아이콘 / Ctrl+F)
 * - onReorder 가 있으면 오른쪽 행을 ☰ 손잡이로 끌어 순서를 바꾼다(그리드 rowMove)
 * - targetColumns 의 editable 칸은 오른쪽 그리드에서 바로 고친다(onEdit)
 */
export function TransferList({ sourceLabel, targetLabel, source, target, onAdd, onRemove, disabled, columns, targetColumns, onReorder, onEdit, height = 260 }: TransferListProps) {
  const targetIds = new Set(target.map((item) => item.id));
  const available = source.filter((item) => !targetIds.has(item.id));
  const sourceCols = columns ?? [{ name: 'label', label: sourceLabel, width: 260 }];
  const targetCols = targetColumns ?? columns ?? [{ name: 'label', label: targetLabel, width: 260 }];
  const editable = targetCols.some((column) => column.editable);
  const sortable = Boolean(onReorder);

  const targetRef = useRef<DaraGridHandle>(null);

  /** 고친 값을 부모로 올린다(추가 / 삭제 / 이동 전에 먼저 부른다) */
  const syncEdits = () => {
    if (!onEdit || !editable) return;
    const byId = new Map(gridRows(targetRef.current).map(toItem).map((row) => [row.id, row]));
    const changed = target.some((item) => {
      const row = byId.get(item.id);
      return row && targetCols.some((column) => column.editable && String(row[column.name] ?? '') !== String(item[column.name] ?? ''));
    });
    if (changed) onEdit(target.map((item) => ({ ...item, ...byId.get(item.id) })));
  };
  const add = (ids: string[]) => {
    if (disabled || ids.length === 0) return;
    syncEdits();
    void onAdd(ids);
  };
  const remove = (ids: string[]) => {
    if (disabled || ids.length === 0) return;
    syncEdits();
    void onRemove(ids);
  };
  const reorder = () => {
    syncEdits();
    const ids = gridRows(targetRef.current).map((row) => String(row.id));
    if (ids.length > 0) onReorder?.(ids);
  };
  // 그리드 옵션은 고정하고(바뀌면 그리드를 다시 만든다) 최신 동작은 ref 로 부른다
  const actions = useRef({ add, remove, reorder, syncEdits });
  actions.current = { add, remove, reorder, syncEdits };

  const sourceKey = JSON.stringify(sourceCols);
  const targetKey = JSON.stringify(targetCols);
  const sourceFields = useMemo(() => [
    ...toFields(sourceCols, false),
    { name: ACTION, label: '', width: 56, renderer: { type: 'button', click: (info: { item?: Row }) => info?.item && actions.current.add([String(info.item.id)]) } },
  ], [sourceKey]);
  const targetFields = useMemo(() => [
    ...toFields(targetCols, true),
    { name: ACTION, label: '', width: 56, editable: false, renderer: { type: 'button', click: (info: { item?: Row }) => info?.item && actions.current.remove([String(info.item.id)]) } },
  ], [targetKey]);

  const sourceOptions = useMemo(() => ({
    rowIdField: 'id',
    search: GRID_SEARCH,
    body: {
      cellDblClick: (info: { item?: Row; field?: { name?: string } }) => {
        if (info?.item && info.field?.name !== ACTION) actions.current.add([String(info.item.id)]);
      },
    },
  }) as unknown as DaraGridOptions, []);
  const targetOptions = useMemo(() => ({
    rowIdField: 'id',
    search: GRID_SEARCH,
    editable,
    body: sortable
      ? {
          rowMove: {
            enabled: true,
            // 그리드가 왼쪽에 끌기 손잡이(☰) 칸을 붙인다
            enabledDragHandle: true,
            // 놓은 뒤 그리드의 행 순서를 부모로 올린다
            dragEnd: () => {
              window.setTimeout(() => actions.current.reorder(), 0);
            },
          },
        }
      : {},
  }) as unknown as DaraGridOptions, [editable, sortable]);

  const sourceItems = useMemo(() => available.map((item) => ({ ...item, [ACTION]: t('추가') })), [source, target]);
  const targetItems = useMemo(() => target.map((item) => ({ ...item, [ACTION]: t('삭제') })), [target]);

  return (
    <div className="flex flex-col items-stretch gap-3 md:flex-row">
      <section aria-label={sourceLabel} className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium">{sourceLabel}</h3>
          <span className="text-xs text-muted-foreground">{t('{0}개', available.length)}</span>
          <Button variant="outline" size="sm" className="ml-auto h-7" disabled={disabled || available.length === 0} onClick={() => add(available.map((item) => item.id))}>
            {t('전체 추가')}
            <ArrowRight />
          </Button>
        </div>
        <div data-testid="transfer-source">
          <DaraGrid items={sourceItems} fields={sourceFields} height={height} options={sourceOptions} />
        </div>
      </section>
      <section aria-label={targetLabel} className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium">{targetLabel}</h3>
          <span className="text-xs text-muted-foreground">{t('{0}개', target.length)}</span>
          <Button variant="outline" size="sm" className="ml-auto h-7" disabled={disabled || target.length === 0} onClick={() => remove(target.map((item) => item.id))}>
            <ArrowLeft />
            {t('전체 삭제')}
          </Button>
        </div>
        {/* 편집을 마치고 나가면 고친 값을 올린다 */}
        <div data-testid="transfer-target" onBlurCapture={() => window.setTimeout(() => actions.current.syncEdits(), 0)}>
          <DaraGrid ref={targetRef} items={targetItems} fields={targetFields} height={height} options={targetOptions} />
        </div>
        <p className="text-xs text-muted-foreground">
          {[
            t('왼쪽 [추가] 또는 두 번 누르기로 넣고 [삭제] 로 뺍니다.'),
            sortable ? t('☰ 를 끌어 순서를 바꿉니다.') : '',
            editable ? t('고칠 수 있는 칸은 두 번 눌러 고칩니다.') : '',
          ].filter(Boolean).join(' ')}
        </p>
      </section>
    </div>
  );
}
