import type { DaraGridHandle, DaraGridOptions, DaraGridProps, GridFieldOption } from '@daracl/grid-react';
import type { PageQuery, PageResult } from '@/common/hooks/usePagedList';
import { DaraGrid } from '@daracl/grid-react';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { t } from '@/common/i18n';
import { FormAlert } from '@/layouts/AuthLayout';
import '@daracl/grid-react/style.css';

/** toolbar 버튼(grid toolbar 의 button renderer) */
export interface GridButton {
  name: string;
  label: string;
  /** daracl grid 아이콘 이름(add, edit, delete, save, refresh, start, stop ...) */
  icon?: string;
  /** dg-primary, dg-danger 등 */
  className?: string;
  onClick: () => void;
  /** 오른쪽(기본) / 왼쪽 */
  position?: 'left' | 'right';
}

/** toolbar 선택 상자(조건) */
export interface GridDropdown {
  name: string;
  label?: string;
  width?: number;
  options: { label: string; value: string }[];
  value?: string;
  onChange: (value: string) => void;
}

export interface ListGridHandle {
  /** 현재 페이지 다시 조회 */
  reload: () => void;
  /** 1 페이지부터 다시 조회 */
  search: () => void;
  checkedItems: <T>() => T[];
  clearChecked: () => void;
}

interface ListGridProps<T> {
  /** 스크린 리더용 이름 */
  label: string;
  fields: GridFieldOption[];
  /** 서버 페이지 조회(기존 목록 API 그대로) */
  load?: (query: PageQuery) => Promise<PageResult<T>>;
  /** 서버 조회 대신 화면에 있는 목록(페이지 없음) */
  items?: T[];
  /** 검색 입력(없으면 검색 칸을 두지 않는다) */
  searchPlaceholder?: string;
  buttons?: GridButton[];
  dropdowns?: GridDropdown[];
  /** 한 페이지 건수 */
  pageSize?: number;
  /** 한 페이지 건수 고르기를 toolbar 에 둔다 */
  pageSizes?: number[];
  /** 체크 상자 열 */
  checkbox?: boolean;
  rowIdField?: string;
  height?: number;
  /** 그리드 본문 스타일(@daracl/grid style). 없으면 그리드 기본값 */
  gridStyle?: DaraGridProps['gridStyle'];
  /** 값이 바뀌면 1 페이지부터 다시 조회(조건 DB 등) */
  deps?: unknown[];
  onRowClick?: (item: T) => void;
  /** 이 열(제목 / 이름)의 값이 있는 칸을 눌렀을 때만 onRowClick 을 부르고 링크처럼 보인다(없으면 행 어디나) */
  rowClickFields?: string[];
  onRowDblClick?: (item: T) => void;
  /** 화면 목록(items)에서 검색어로 거를 때(Enter / 검색 버튼) */
  onSearch?: (value: string) => void;
  /** renderer type 'button' 인 열을 눌렀을 때(열 이름, 행) */
  onCellButton?: (name: string, item: T) => void;
}

type Row = Record<string, unknown>;

/** 링크 열에서 값이 있는 칸만 누를 수 있다 */
function hasValue(value: unknown): boolean {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

/**
 * 매니저 / 관리자 목록 공통 grid(@daracl/grid). 위쪽 toolbar 에 검색, 조건, 버튼을 두고
 * 서버 페이지(page / pageSize / searchValue)로 조회한다.
 * grid-react 는 옵션을 값으로 비교하므로 콜백은 ref 로 연결해 옵션을 바꾸지 않는다.
 */
function ListGridInner<T>({
  label,
  fields,
  load,
  items,
  searchPlaceholder,
  buttons = [],
  dropdowns = [],
  pageSize: initialPageSize = 10,
  pageSizes,
  checkbox = false,
  rowIdField,
  height = 420,
  gridStyle,
  deps = [],
  onRowClick,
  rowClickFields,
  onRowDblClick,
  onCellButton,
  onSearch,
}: ListGridProps<T>, ref: React.Ref<ListGridHandle>) {
  const gridRef = useRef<DaraGridHandle>(null);
  const [error, setError] = useState<string | null>(null);
  // 한 페이지 건수를 바꾸면 그 건수로 grid 를 다시 만든다
  const [pageSize, setPageSize] = useState(initialPageSize);
  const hasToolbarRef = useRef(false);
  const callbacks = useRef({ load, buttons, dropdowns, onRowClick, onRowDblClick, onCellButton, onSearch });
  callbacks.current = { load, buttons, dropdowns, onRowClick, onRowDblClick, onCellButton, onSearch };

  // 옵션 모양이 바뀔 때만 grid 를 다시 만든다(콜백은 ref)
  const shape = JSON.stringify({
    fields: fields.map((field) => ({ ...field, renderer: field.renderer ? { ...field.renderer, click: undefined } : undefined })),
    buttons: buttons.map(({ name, label: text, icon, className, position }) => ({ name, text, icon, className, position })),
    dropdowns: dropdowns.map(({ name, label: text, width, options }) => ({ name, text, width, options })),
    searchPlaceholder,
    pageSize,
    pageSizes,
    checkbox,
    rowIdField,
    height,
    rowClickFields,
    remote: !!load,
  });

  const options = useMemo<DaraGridOptions>(() => {
    const left = [
      ...dropdowns.map((dropdown) => ({
        name: dropdown.name,
        label: dropdown.label,
        width: dropdown.width ?? 140,
        defaultValue: dropdown.value ?? dropdown.options[0]?.value ?? '',
        renderer: { type: 'dropdown', listItem: { list: dropdown.options } },
        change: ({ value }: { value: unknown }) => {
          const next = Array.isArray(value) ? String(value[0] ?? '') : String(value ?? '');
          callbacks.current.dropdowns.find((item) => item.name === dropdown.name)?.onChange(next);
        },
      })),
      ...(searchPlaceholder ? [searchItem(searchPlaceholder)] : []),
      ...(pageSizes
        ? [{
            name: 'pageSize',
            width: 90,
            defaultValue: String(pageSize),
            renderer: { type: 'dropdown', listItem: { list: pageSizes.map((size) => ({ label: t('{0}건', size), value: String(size) })) } },
            change: ({ value }: { value: unknown }) => {
              setPageSize(Number(Array.isArray(value) ? value[0] : value) || initialPageSize);
            },
          }]
        : []),
      ...buttons.filter((button) => button.position === 'left').map(toButton),
    ];
    function searchItem(placeholder: string) {
      return {
        name: 'searchValue',
        renderer: 'search',
        placeholder,
        width: 180,
        // 화면 목록이면 검색어를 넘긴다(서버 조회는 toolbar remote 가 한다)
        search: () => {
          if (callbacks.current.load) return undefined;
          callbacks.current.onSearch?.(String(gridRef.current?.grid?.getToolbarValues()?.searchValue ?? '').trim());
          return false;
        },
      };
    }
    const right = buttons.filter((button) => button.position !== 'left').map(toButton);
    function toButton(button: GridButton) {
      return {
        name: button.name,
        label: button.label,
        width: 'auto',
        renderer: { type: 'button', icon: button.icon },
        rendererClassName: button.className,
        click: () => callbacks.current.buttons.find((item) => item.name === button.name)?.onClick(),
      };
    }
    const hasToolbar = left.length + right.length > 0;
    hasToolbarRef.current = hasToolbar;
    const clickFields = rowClickFields ? new Set(rowClickFields) : null;
    const buttonFields = new Set(fields.filter((field) => (field.renderer as { type?: string } | undefined)?.type === 'button').map((field) => field.name ?? ''));
    return {
      height,
      rowIdField,
      selectionMode: 'row',
      // 버튼 열은 onCellButton 으로 보낸다
      fields: fields.map((field) => {
        if (field.renderer && (field.renderer as { type?: string }).type === 'button') {
          return { ...field, renderer: { ...field.renderer, click: (info: { item?: Row }) => info?.item && callbacks.current.onCellButton?.(field.name ?? '', info.item as T) } };
        }
        // 누를 수 있는 열은 링크 모양
        if (!clickFields?.has(field.name ?? '')) return field;
        // 필드에 있던 cellClassName(grid 색 class 등)에 링크 class 를 더한다
        const own = field.cellClassName;
        return {
          ...field,
          cellClassName: (info: { item?: Row }) => {
            const base = typeof own === 'function' ? (own as (value: unknown) => string)(info) : (own ?? '');
            const link = hasValue(info?.item?.[field.name ?? '']) ? 'varsql-link-cell' : '';
            return [base, link].filter(Boolean).join(' ');
          },
        };
      }),
      aside: checkbox ? { rowCheckbox: { enabled: true, width: 28 } } : undefined,
      toolbar: hasToolbar
        ? {
            enabled: true,
            height: 38,
            remote: load ? { trigger: ['search'] } : false,
            items: [[{ position: 'left', children: left }, { position: 'right', children: right }]],
          }
        : { enabled: false },
      footer: load ? { enabled: true, paging: { enabled: true } } : { enabled: false },
      body: {
        cellClick: (info: { item?: Row; field?: { name?: string } }) => {
          // 버튼 열은 onCellButton 만 부른다
          const name = info.field?.name ?? '';
          if (info?.item && !buttonFields.has(name) && (!clickFields || (clickFields.has(name) && hasValue(info.item[name])))) callbacks.current.onRowClick?.(info.item as T);
        },
        cellDblClick: (info: { item?: Row }) => {
          if (info?.item) callbacks.current.onRowDblClick?.(info.item as T);
        },
      },
      dataSource: load
        ? {
            autoLoad: true,
            paging: { mode: 'server', pageSize },
            load: async (params: Record<string, unknown>) => {
              setError(null);
              try {
                const query: PageQuery = {
                  page: Number(params.page) || 1,
                  pageSize: Number(params.pageSize) || pageSize,
                  searchValue: String(params.searchValue ?? '').trim(),
                };
                const result = await callbacks.current.load!(query);
                return { items: result.list as Row[], total: result.pagination?.totalCount ?? result.list.length };
              } catch (e) {
                setError((e as Error).message);
                return { items: [], total: 0 };
              }
            },
          }
        : undefined,
    } as unknown as DaraGridOptions;
    // shape 가 같으면 같은 옵션을 쓴다
  }, [shape]);

  // 조건이 바뀌면 1 페이지부터
  const depsKey = JSON.stringify(deps);
  /** toolbar 가 없으면 getToolbarValues 가 오류를 낸다 */
  const toolbarValues = () => {
    const grid = gridRef.current?.grid;
    if (!grid || !hasToolbarRef.current) return {};
    return { ...grid.getToolbarValues() };
  };
  const depsRef = useRef(depsKey);
  useEffect(() => {
    // 처음 그릴 때(StrictMode 두 번 실행 포함)는 autoLoad 가 조회한다
    if (depsRef.current === depsKey) return;
    depsRef.current = depsKey;
    const grid = gridRef.current?.grid;
    if (grid && load) void grid.searchRemote(toolbarValues());
  }, [depsKey]);

  useImperativeHandle(ref, () => ({
    reload: () => void gridRef.current?.grid?.reload().catch((e: Error) => toast.error(e.message)),
    search: () => {
      const grid = gridRef.current?.grid;
      if (grid) void grid.searchRemote(toolbarValues());
    },
    checkedItems: () => (gridRef.current?.grid?.getCheckedItems() ?? []) as never[],
    clearChecked: () => gridRef.current?.grid?.setAllCheckedItems(false),
  }), []);

  return (
    <div className="flex min-w-0 flex-col gap-2" role="region" aria-label={label}>
      {error && <FormAlert type="error">{error}</FormAlert>}
      <DaraGrid ref={gridRef} options={options} items={load ? undefined : (items as Row[] | undefined) ?? []} gridStyle={gridStyle} className="varsql-list-grid" />
    </div>
  );
}

export const ListGrid = forwardRef(ListGridInner) as <T>(props: ListGridProps<T> & { ref?: React.Ref<ListGridHandle> }) => ReturnType<typeof ListGridInner>;
