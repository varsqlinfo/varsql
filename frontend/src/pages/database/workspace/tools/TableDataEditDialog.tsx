import type { DaraGridHandle, DaraGridOptions, GridFieldOption } from '@daracl/grid-react';
import type { MouseEvent } from 'react';
import type { TableEditInfo } from '../apis/tools';
import type { EditColumn, EditData, GridItem } from './tableDataEdit';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import { DaraGrid } from '@daracl/grid-react';
import { RefreshCw, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { WORKSPACE_GRID_BODY, WORKSPACE_GRID_STYLE } from '@/common/components/grid/gridSearch';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { escapeHtml } from '@/common/utils/html';
import { createUid } from '@/common/utils/uid';
import { ApiError } from '@/http/api-result';
import { FormAlert } from '@/layouts/AuthLayout';
import { executeSql } from '../apis';
import { applyTableEdits, fetchTableEditInfo } from '../apis/tools';
import { LongTextEditorDialog } from './LongTextEditorDialog';
import { appendEditRows, appendWhereColumn, diffGridItems, editSummary, fieldOf, keepLongText, keyTypeMessage, newGridItem, notSingleRowMessage, previewLongText, ROW_DELETE, ROW_EDIT, ROW_KEY, toEditData, toGridItems, withWhere } from './tableDataEdit';

interface TableDataEditDialogProps {
  conuid: string;
  /** 수정할 테이블. null 이면 닫힌 상태 */
  objectName: string | null;
  schema: string;
  /** 읽어 올 행 수(작업 화면의 LIMIT) */
  limit: number;
  onClose: () => void;
}

/** 서버가 한 건이 아니어서 되돌렸을 때의 body.item */
interface NotSingleRow {
  reason?: string;
  rowIndex?: number;
  affected?: number;
}

/** 폼 창 : 새 행 입력(add) 또는 고른 행 보기 / 고치기(view) */
/**
 * 폼에서 편집기로 열 수 있는 컬럼 : 긴 글 컬럼과, 타입 이름이 글 타입(TEXT, CLOB, JSON, XML)인 컬럼.
 * 뒤쪽은 드라이버가 일반 글자로 알려 줘 표의 칸에서도 고칠 수 있다(SQLite 의 TEXT 등)
 */
const usesEditor = (column: EditColumn) => column.editable && (column.longText || /TEXT|CLOB|JSON|XML/i.test(column.typeName));

interface FormState {
  mode: 'add' | 'view';
  /** view : 고른 행의 고유 값 */
  key?: string;
  values: Record<string, unknown>;
}

/** 표 바깥(창의 머리줄 · 안내 문구 · 버튼 줄 · 여백)이 차지하는 높이(px) */
const DIALOG_CHROME = 300;
const MIN_GRID_HEIGHT = 240;
/** 창을 화면 높이에 맞게 열었을 때 표의 높이 */
const gridHeightOf = () => Math.max(MIN_GRID_HEIGHT, (typeof window === 'undefined' ? 0 : window.innerHeight) - DIALOG_CHROME);
const EMPTY_COUNTS = { inserted: 0, updated: 0, deleted: 0 };
/** 세로 스크롤 막대와 끝 사이가 이 값(px) 이내면 끝에 닿은 것으로 보고 다음 행을 이어 읽는다 */
const LOAD_MORE_GAP = 4;

/**
 * 테이블 데이터 수정(객체 우클릭 > 데이터 수정).
 * 그리드(@daracl/grid)에서 칸을 고치고, 그리드 툴바로 행을 추가(표에 바로 / 폼으로)한다.
 * 행 맨 앞의 [수정] 은 그 행을 폼으로 열고, [삭제] 는 그 행에 삭제 표시를 한다(다시 누르면 푼다. 추가한 행은 바로 뺀다).
 * 삭제 표시는 그리드의 soft 삭제(deleteMode 'soft', removeItems / restoreItems)가 맡는다 — 표시한 행은 그리드가 편집을 막고 모양도 그린다.
 * 창은 처음부터 화면 높이에 맞춰 크게 연다.
 * 저장하면 확인을 받고 서버에 반영한다. 바뀐 내용은 그리드의 현재 행과 조회한 값을 비교해서 구한다.
 * 행은 DB 의 행 식별자 → primary key → 모든 컬럼 순서로 찾는다(서버가 정한다).
 * 한 행의 처리가 정확히 한 건에 반영되지 않으면 서버가 모두 되돌리고, 여기서는 그 행을 알려준다.
 */
export function TableDataEditDialog({ conuid, objectName, schema, limit, onClose }: TableDataEditDialogProps) {
  const [info, setInfo] = useState<TableEditInfo | null>(null);
  const [data, setData] = useState<EditData>({ columns: [], rows: [] });
  /** 표에 처음 채우는 행. 이어 읽은 행은 그리드에 직접 붙이므로(고친 내용을 지키려고) 다시 조회할 때만 바꾼다 */
  const [gridItems, setGridItems] = useState<GridItem[]>([]);
  /** 다음에 이어 읽을 행이 더 있을 수 있는지(마지막 조회가 한 번에 읽는 행 수를 채웠는지) */
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  /** 긴 글 편집기로 연 칸. key 가 있으면 표의 행, 없으면 열려 있는 폼의 칸 */
  const [longText, setLongText] = useState<{ index: number; value: string; key?: string } | null>(null);
  /**
   * 표의 높이 : 창을 화면 높이에 맞춰 열고, 브라우저 크기가 바뀌면 따라간다.
   * 이 값은 그리드를 담는 영역의 높이(style)로만 쓴다. 그리드의 height 옵션으로 넘기면 값이 바뀔 때마다 그리드가 새로 만들어져
   * 고친 칸 · 삭제 표시 · 추가한 행 · 이어 읽은 행이 사라진다. 그리드는 height 'auto' 로 두어 영역의 크기를 스스로 따라가게 한다
   */
  const [gridHeight, setGridHeight] = useState(gridHeightOf);
  useEffect(() => {
    const onResize = () => setGridHeight(gridHeightOf());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const gridRef = useRef<DaraGridHandle>(null);
  const formRef = useRef<DaraFormHandle>(null);
  /** 지금 표에 적용된 조회 조건 */
  const whereRef = useRef('');
  /** 추가한 행의 순번 */
  const newSeq = useRef(0);
  /** 그리드 툴바의 콜백은 고정하고 최신 값은 ref 로 읽는다 */
  const stateRef = useRef({ data, busy, info, hasMore, loading, loadingMore });
  stateRef.current = { data, busy, info, hasMore, loading, loadingMore };
  /** 표 영역(스크롤이 끝에 닿았는지 볼 때 쓴다) */
  const regionRef = useRef<HTMLDivElement>(null);

  /** 조회한 값으로 표를 새로 채운다 */
  const resetData = useCallback((next: EditData, more = false) => {
    setData(next);
    setGridItems(toGridItems(next));
    setHasMore(more);
  }, []);

  /** where : 툴바에 적은 조건. 조회에 성공하면 whereRef 에 남겨 다시 조회 / 저장 뒤에도 같은 조건으로 읽는다 */
  const load = useCallback(async (where = '') => {
    if (!objectName) return;
    setLoading(true);
    setError(null);
    setCounts(EMPTY_COUNTS);
    newSeq.current = 0;
    try {
      const editInfo = await fetchTableEditInfo(conuid, objectName, schema);
      setInfo(editInfo);
      if (!editInfo.editable) {
        resetData({ columns: [], rows: [] });
        setError(editInfo.message === 'NOT_SUPPORTED' ? t('이 DB 는 데이터 수정을 지원하지 않습니다.') : t('이 테이블은 행을 찾을 수 있는 컬럼이 없어 수정할 수 없습니다.'));
        return;
      }
      const results = await executeSql(conuid, { sql: withWhere(editInfo.selectSql, where), limit, requid: createUid(), schema: schema || undefined });
      const first = toEditData(editInfo, results.find((result) => result.column));
      // 한 번에 읽는 행 수를 다 채웠으면 뒤에 행이 더 있을 수 있다
      resetData(first, first.rows.length >= limit);
      whereRef.current = where;
    } catch (e) {
      // 조건이 틀려 실패했으면 표는 그대로 두고 알린다(조건을 고쳐 다시 조회할 수 있게)
      if (!where) resetData({ columns: [], rows: [] });
      // 서버의 SQL 오류 문구에는 줄바꿈이 <br/> 로 들어 있다
      const message = (e as Error).message.replace(/<br\s*\/?>/gi, '\n');
      setError(where ? `${t('조건으로 조회하지 못했습니다.')}\n${message}` : message);
    } finally {
      setLoading(false);
    }
  }, [conuid, objectName, schema, limit, resetData]);

  useEffect(() => {
    whereRef.current = '';
    // 다른 테이블을 열 때 앞 테이블의 표가 남지 않게 비운다
    resetData({ columns: [], rows: [] });
    if (objectName) void load();
    else setInfo(null);
  }, [objectName, load, resetData]);

  /**
   * 이어 읽기 : 지금까지 읽은 행 다음부터 한 번 더 읽어 표 뒤에 붙인다(같은 조회 조건).
   * 고친 칸 · 삭제 표시 · 추가한 행은 그대로 둔다 — 그리드에 조회한 행으로 붙이고(addItems), 추가한 행이 있으면 그 앞에 넣는다.
   */
  const loadMore = async () => {
    const current = stateRef.current;
    const grid = gridRef.current?.grid;
    if (!objectName || !grid || !current.info?.editable || !current.hasMore || current.loading || current.loadingMore || current.busy) return;
    stateRef.current.loadingMore = true;
    setLoadingMore(true);
    try {
      const results = await executeSql(conuid, { sql: withWhere(current.info.selectSql, whereRef.current), limit, offset: current.data.rows.length, requid: createUid(), schema: schema || undefined });
      const page = toEditData(current.info, results.find((result) => result.column)).rows;
      // 그 사이에 다시 조회했으면(다른 조건, 저장) 버린다
      if (stateRef.current.data !== current.data) return;
      const merged = appendEditRows(current.data, page);
      const added = toGridItems(merged).slice(current.data.rows.length);
      if (added.length > 0) {
        const firstNew = (grid.getAllItems() as GridItem[]).find((item) => String(item[ROW_KEY]).startsWith('n'));
        grid.addItems(added, firstNew ? { rowId: String(firstNew[ROW_KEY]), position: 'before' } : {});
        setData(merged);
      }
      setHasMore(page.length >= limit);
    } catch (e) {
      setError(`${t('다음 행을 읽지 못했습니다.')}\n${(e as Error).message.replace(/<br\s*\/?>/gi, '\n')}`);
    } finally {
      setLoadingMore(false);
    }
  };

  /**
   * 세로 스크롤이 움직인 뒤 : 스크롤 막대가 끝에 닿았으면 다음 행을 읽는다.
   * 그리드는 행을 재사용해 그리므로(가상 스크롤) 그려진 행으로는 끝인지 알 수 없어 스크롤 막대의 위치로 본다.
   * 이미 끝에 있을 때 더 내리면 그리드가 알리지 않으므로 표 영역의 휠 입력에서도 부른다.
   */
  const loadMoreAtEnd = () => {
    if (!stateRef.current.hasMore || stateRef.current.loadingMore) return;
    requestAnimationFrame(() => {
      const bar = regionRef.current?.querySelector('.dg-scroll.dg-vertical');
      const track = bar?.querySelector('.dg-scroll-track')?.getBoundingClientRect();
      const thumb = bar?.querySelector('.dg-scroll-thumb')?.getBoundingClientRect();
      // 스크롤 막대가 없으면(행이 화면보다 적으면) 아래의 "다음 행 읽기" 로 읽는다
      if (!track || !thumb || track.height === 0 || thumb.height === 0) return;
      if (track.bottom - thumb.bottom <= Math.max(LOAD_MORE_GAP, track.height * 0.02)) void loadMore();
    });
  };

  // 표를 다시 채우면 그리드가 툴바 입력을 비운다. 적용한 조회 조건을 다시 넣는다
  useEffect(() => {
    const grid = gridRef.current?.grid;
    if (grid && whereRef.current) grid.setToolbarValues({ where: whereRef.current });
  }, [gridItems]);

  /** 그리드의 현재 행 */
  const currentItems = () => (gridRef.current?.grid?.getAllItems() ?? gridItems) as GridItem[];
  /** 그리드가 삭제 표시(soft 삭제, 상태 D)한 행의 키 */
  const deletedKeys = (items: GridItem[]) => {
    const grid = gridRef.current?.grid;
    return new Set(grid ? items.map((item) => String(item[ROW_KEY])).filter((key) => grid.getItemStatus(key) === 'D') : []);
  };
  const diffOf = (items: GridItem[]) => diffGridItems(stateRef.current.data, items, deletedKeys(items));
  const currentDiff = () => diffOf(currentItems());
  /** 바뀐 행 수를 다시 센다(저장 버튼, 안내 문구) */
  const refreshCounts = (items?: GridItem[]) => {
    const diff = diffOf(items ?? currentItems());
    setCounts({ inserted: diff.inserted, updated: diff.updated, deleted: diff.deleted });
  };

  /** 표에 빈 행을 추가한다 */
  const addRow = () => {
    const grid = gridRef.current?.grid;
    if (!grid || stateRef.current.busy) return;
    const item = newGridItem(stateRef.current.data, ++newSeq.current);
    grid.createItem(item, {});
    grid.selectRowById(item[ROW_KEY] as string, {} as never);
    refreshCounts();
  };

  /**
   * 폼에 연 행의 긴 글(CLOB 등) 전체 값(필드 이름 → 값). 폼의 칸에는 앞부분만 보이고(previewLongText) 고칠 수 없다.
   * 전체 값은 여기에 두고 편집기로 고친다 — 긴 글을 입력칸에 통째로 넣으면 브라우저가 멈출 수 있다
   */
  const formLong = useRef<Record<string, string>>({});

  /** 폼에 넣을 값 : 긴 글 칸은 전체 값을 따로 두고 앞부분만 넣는다 */
  const toFormValues = (item: GridItem): GridItem => {
    const values: GridItem = { ...item };
    formLong.current = {};
    data.columns.forEach((column, index) => {
      if (!column.longText) return;
      const name = fieldOf(index);
      formLong.current[name] = String(item[name] ?? '');
      values[name] = previewLongText(item[name]);
    });
    return values;
  };

  const openAddForm = () => {
    if (stateRef.current.busy) return;
    setFormError(null);
    setForm({ mode: 'add', values: toFormValues({}) });
  };

  /** 행 앞의 [수정] : 그 행을 폼으로 연다(값을 고쳐 표에 적용할 수 있다) */
  const openViewForm = (key: string) => {
    const item = gridRef.current?.grid?.getItemById(key) as GridItem | undefined;
    if (!item || stateRef.current.busy) return;
    setFormError(null);
    setForm({ mode: 'view', key, values: toFormValues(item) });
  };

  /**
   * 행 앞의 [삭제] : 조회한 행은 표에 그대로 두고 삭제 표시만 한다(저장할 때 삭제된다). 다시 누르면 표시를 푼다.
   * 추가한 행은 DB 에 없으므로 그리드가 표에서 바로 뺀다(softDeleteNewRows false)
   */
  const removeRow = (key: string) => {
    const grid = gridRef.current?.grid;
    if (!grid || stateRef.current.busy) return;
    if (grid.getItemStatus(key) === 'D') grid.restoreItems([key]);
    else grid.removeItems([key]);
    refreshCounts();
  };
  /** 긴 글 칸을 두 번 누르면 편집기로 연다(칸에서는 고치지 않는다) */
  const openCellEditor = (key: string, fieldName: string) => {
    const index = data.columns.findIndex((column, columnIndex) => column.longText && fieldOf(columnIndex) === fieldName);
    const item = gridRef.current?.grid?.getItemById(key) as GridItem | undefined;
    if (index < 0 || !item || stateRef.current.busy) return;
    setLongText({ index, key, value: String(item[fieldName] ?? '') });
  };

  /** 폼의 칸을 편집기로 연다. 긴 글은 따로 둔 전체 값으로, 그 밖의 글 칸은 지금 폼에 적힌 값으로 */
  const openFormEditor = (index: number) => {
    const name = fieldOf(index);
    const value = data.columns[index]?.longText ? formLong.current[name] : formRef.current?.values<Record<string, unknown>>()[name];
    setLongText({ index, value: value === null || value === undefined ? '' : String(value) });
  };

  /** 편집기의 값을 표의 칸(또는 폼의 칸)에 넣는다 */
  const applyLongText = (value: string) => {
    if (!longText) return;
    const name = fieldOf(longText.index);
    if (longText.key !== undefined) {
      const grid = gridRef.current?.grid;
      const current = grid?.getItemById(longText.key) as GridItem | undefined;
      if (grid && current) grid.updateItems([{ [ROW_KEY]: longText.key, [name]: keepLongText(current[name], value) }]);
      refreshCounts();
    } else {
      if (data.columns[longText.index]?.longText) {
        // 전체 값은 따로 두고 폼에는 앞부분만 보인다. 값을 넣으면 잠금이 풀리므로 다시 잠근다
        formLong.current[name] = value;
        formRef.current?.setValues({ [name]: previewLongText(value) }, false);
        formRef.current?.setDisabled(name, true);
      } else {
        formRef.current?.setValues({ [name]: value }, false);
      }
    }
    setLongText(null);
  };

  /** 그리드의 버튼 열 콜백은 고정하고 최신 함수는 ref 로 부른다 */
  /** 머리글의 help 를 누르면 그 컬럼 이름을 툴바의 WHERE 조건 끝에 넣고 이어서 적을 수 있게 입력칸으로 간다(SQL 결과 표의 help 와 같은 방식) */
  const insertWhereColumn = (fieldName: string | undefined) => {
    const grid = gridRef.current?.grid;
    const column = stateRef.current.data.columns.find((_, index) => fieldOf(index) === fieldName);
    if (!grid || !column) return;
    const where = appendWhereColumn(String(grid.getToolbarValues()?.where ?? ''), column.name);
    grid.setToolbarValues({ where });
    const input = regionRef.current?.querySelector<HTMLInputElement>('.dg-toolbar input');
    if (input) {
      input.focus();
      input.setSelectionRange(where.length, where.length);
    }
  };

  const rowActions = useRef({ openViewForm, removeRow, openCellEditor, loadMoreAtEnd, insertWhereColumn });
  rowActions.current = { openViewForm, removeRow, openCellEditor, loadMoreAtEnd, insertWhereColumn };

  /** 폼의 값을 표에 넣는다(add : 새 행, view : 고른 행) */
  const applyForm = () => {
    const grid = gridRef.current?.grid;
    if (!grid || !form) return;
    // 필수 칸이 비어 있으면 폼이 그 칸 아래에 알리고 초점을 옮긴다
    const values = formRef.current?.validate();
    if (!values) return;
    // 고른 행의 지금 값(긴 글은 줄바꿈 표기만 달라졌으면 그대로 둔다)
    const current = form.mode === 'view' && form.key !== undefined ? grid.getItemById(form.key) as GridItem | undefined : undefined;
    const fields = Object.fromEntries(data.columns.flatMap((column, index) => {
      if (!column.editable) return [];
      const name = fieldOf(index);
      if (!column.longText) return [[name, values[name] ?? '']];
      // 긴 글 : 폼의 칸(앞부분)이 아니라 따로 둔 전체 값을 넣는다
      const value = formLong.current[name] ?? '';
      return [[name, current ? keepLongText(current[name], value) : value]];
    }));
    const emptyLong = data.columns.find((column, index) => column.longText && column.required && fields[fieldOf(index)] === '');
    if (emptyLong) {
      setFormError(t('{0} 값을 편집기로 열어 입력하세요.', emptyLong.name));
      return;
    }
    if (form.mode === 'add') {
      if (Object.values(fields).every((value) => String(value) === '')) {
        setFormError(t('값을 하나 이상 입력하세요.'));
        return;
      }
      grid.createItem(newGridItem(data, ++newSeq.current, fields), {});
    } else {
      grid.updateItems([{ [ROW_KEY]: form.key, ...Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, String(value)])) }]);
    }
    setForm(null);
    refreshCounts();
  };

  const fields = useMemo<GridFieldOption[]>(() => [
    // 맨 앞의 버튼 열. 가로로 넘겨도 보이도록 왼쪽에 고정한다(fixedLeftIndex)
    ...[
      { name: ROW_EDIT, icon: 'varsql-icon-edit', run: (key: string) => rowActions.current.openViewForm(key) },
      { name: ROW_DELETE, icon: 'varsql-icon-delete', run: (key: string) => rowActions.current.removeRow(key) },
    ].map(({ name, icon, run }) => ({
      name,
      label: '',
      width: 34,
      // 아이콘으로 보인다(index.css 의 varsql-icon-cell). 버튼 글자(수정 / 삭제)는 그대로 둔다
      cellClassName: `varsql-icon-cell ${icon}`,
      align: 'center',
      editable: false,
      // 삭제 표시한 행은 그리드가 클릭을 막는다. 삭제 버튼만 살려 다시 눌러 표시를 풀 수 있게 한다
      enabledOnDeleted: name === ROW_DELETE,
      sort: false,
      resize: false,
      renderer: {
        type: 'button',
        click: (info: { item?: GridItem }) => {
          if (info?.item) run(String(info.item[ROW_KEY]));
        },
      },
    } as unknown as GridFieldOption)),
    ...data.columns.map((column, index) => ({
      name: fieldOf(index),
      label: `${column.name}${column.required ? ' *' : ''}${column.primaryKey ? ' (PK)' : ''}`,
      width: 150,
      align: column.number ? 'right' : 'left',
      headerHelp: t('<b>{0}</b> {1}<br>누르면 WHERE 조건에 컬럼 이름을 넣습니다.', escapeHtml(column.name), escapeHtml(column.typeName ?? '')),
      // 긴 글(CLOB 등)은 칸에서 고치지 않는다 — 한 줄 입력으로는 줄바꿈이 사라진다. 행 앞의 수정 버튼(폼)에서 고친다
      editable: column.editable && !column.longText,
    } as GridFieldOption)),
  ], [data.columns]);

  const gridOptions = useMemo(() => ({
    editable: true,
    // 높이는 그리드를 담는 영역(style)을 따라간다. 숫자로 넘기면 크기가 바뀔 때 그리드가 새로 만들어진다
    height: 'auto',
    rowIdField: ROW_KEY,
    // 조회한 행의 삭제는 그리드의 삭제 표시(soft 삭제)로 남기고, 저장한 적 없는 추가 행은 표에서 바로 뺀다
    deleteMode: 'soft',
    softDeleteNewRows: false,
    // 여러 칸을 끌어서 고르고 복사 / 붙여 넣을 수 있다(결과 표와 같다)
    selectionMode: 'multiCell',
    fixedLeftIndex: 2,
    // 열 폭을 정한 값 그대로 둔다(남는 폭을 나눠 주면 아이콘 열까지 넓어진다)
    enabledWidthFixed: true,
    // 표를 끝까지 내리면 다음 행을 이어 읽는다
    scroll: { vertical: { onUpdate: () => rowActions.current.loadMoreAtEnd() } },
    // 머리글의 help(▲) : 마우스를 올리면 타입을 보여 주고, 누르면 컬럼 이름을 WHERE 조건에 넣는다.
    // enabled 를 끄면 headerHelp 를 적은 열(데이터 컬럼)에만 나온다 — 수정 / 삭제 아이콘 열에는 없다
    header: { help: { enabled: false, showDelay: 300, click: (info: { field?: { name?: string } }) => rowActions.current.insertWhereColumn(info?.field?.name) } },
    body: {
      ...WORKSPACE_GRID_BODY,
      // 긴 글(CLOB 등) 칸을 두 번 누르면 편집기를 연다
      cellDblClick: (info: { item?: GridItem; field?: { name?: string } }) => {
        if (info?.item && info.field?.name) rowActions.current.openCellEditor(String(info.item[ROW_KEY]), info.field.name);
      },
    },
    toolbar: {
      enabled: true,
      height: 38,
      items: [[
        {
          position: 'left',
          children: [{
            name: 'where',
            label: 'WHERE',
            renderer: 'search',
            placeholder: t('조건 (예: id > 10 and name like \'a%\')'),
            width: 360,
            // Enter 나 돋보기를 누르면 그 조건으로 다시 읽는다
            search: () => {
              void filterRef.current();
              return false;
            },
          }],
        },
        {
          position: 'right',
          children: [
            { name: 'addRow', label: t('행 추가'), width: 'auto', renderer: { type: 'button', icon: 'add' }, click: () => addRow() },
            { name: 'addForm', label: t('폼으로 추가'), width: 'auto', renderer: { type: 'button', icon: 'add' }, click: () => openAddForm() },
          ],
        },
      ]],
    },
    // 툴바 콜백은 ref 로 최신 값을 읽으므로 옵션을 다시 만들지 않는다
  }) as unknown as DaraGridOptions, []);

  /** 폼의 필드. add : 고칠 수 있는 컬럼만, view : 모든 컬럼(고칠 수 없는 컬럼은 잠근다) */
  const formFields = useMemo<FormFieldDef[]>(() => data.columns.flatMap((column, index) => (column.editable || form?.mode === 'view'
    ? [{
        name: fieldOf(index),
        label: column.primaryKey ? `${column.name} (PK)` : column.name,
        renderType: column.longText ? 'textarea' : 'text',
        // 필수(NOT NULL 이고 기본값이 없다)는 추가 / 수정 폼 모두에 표시하고 비우면 막는다
        // 긴 글은 폼이 아니라 편집기에서 채우므로 폼의 필수 검사에서는 뺀다(적용할 때 따로 확인한다)
        required: column.required && !column.longText,
        disabled: !column.editable || column.longText,
        description: column.longText ? `${column.typeName} · ${t('앞부분만 보입니다. 편집기로 열어 고치세요.')}${column.required ? ' *' : ''}` : column.typeName,
      } as FormFieldDef]
    : [])), [data.columns, form?.mode]);

  // 고칠 수 없는 컬럼(자동 증가, BLOB 등)과 긴 글 칸(편집기로만 고친다)을 잠근다.
  // 필드 정의의 disabled 는 폼이 처음 값을 넣으며 초기화할 때 풀리므로, 폼이 만들어진 뒤에 다시 잠근다
  useEffect(() => {
    if (!form) return;
    data.columns.forEach((column, index) => {
      if (column.longText || (form.mode === 'view' && !column.editable)) formRef.current?.setDisabled(fieldOf(index), true);
    });
  }, [form, data.columns]);

  /**
   * 아이콘 버튼(행 앞의 수정 / 삭제)에 마우스를 올리면 버튼의 글자를 툴팁으로 보인다.
   * 그리드의 button 칸은 툴팁을 달지 않고 칸을 다시 그리기도 해서, 올렸을 때 title 을 넣는다
   */
  const showIconTitle = (event: MouseEvent<HTMLDivElement>) => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>('td.varsql-icon-cell');
    const label = cell?.textContent?.trim();
    if (cell && label && cell.title !== label) cell.title = label;
  };

  const total = counts.inserted + counts.updated + counts.deleted;

  const close = async () => {
    if (busy) return;
    if (currentDiff().rows.length > 0 && !await confirmDialog({ title: t('데이터 수정'), message: t('저장하지 않은 변경이 있습니다. 닫을까요?'), confirmLabel: t('닫기') })) return;
    onClose();
  };

  const reload = async () => {
    if (currentDiff().rows.length > 0 && !await confirmDialog({ title: t('데이터 수정'), message: t('저장하지 않은 변경이 있습니다. 다시 조회할까요?'), confirmLabel: t('다시 조회') })) return;
    await load(whereRef.current);
  };

  /** 툴바의 WHERE 조건으로 다시 읽는다 */
  const applyFilter = async () => {
    if (stateRef.current.busy) return;
    const where = String(gridRef.current?.grid?.getToolbarValues()?.where ?? '').trim();
    if (currentDiff().rows.length > 0 && !await confirmDialog({ title: t('데이터 수정'), message: t('저장하지 않은 변경이 있습니다. 다시 조회할까요?'), confirmLabel: t('다시 조회') })) return;
    await load(where);
  };
  /** 그리드 툴바의 콜백은 고정하고 최신 함수는 ref 로 부른다 */
  const filterRef = useRef(applyFilter);
  filterRef.current = applyFilter;

  /** 바꾼 내용을 버리고 조회한 값으로 되돌린다 */
  const revert = () => {
    newSeq.current = 0;
    gridRef.current?.grid?.setItems(toGridItems(data));
    setError(null);
    refreshCounts(toGridItems(data));
  };

  const save = async () => {
    if (!objectName) return;
    const diff = currentDiff();
    setCounts({ inserted: diff.inserted, updated: diff.updated, deleted: diff.deleted });
    if (diff.rows.length === 0) {
      toast.info(t('변경한 내용이 없습니다.'));
      return;
    }
    // 추가한 행에 필수 값이 빠져 있으면 보내지 않는다
    if (diff.missing.length > 0) {
      const { ref, columns } = diff.missing[0];
      gridRef.current?.grid?.selectRowById(ref.key, {} as never);
      setError(t('{0}번째 행 : 필수 값({1})을 입력하세요.', ref.no, columns.join(', ')));
      return;
    }
    // 서버에 반영하기 전에 확인을 받는다
    if (!await confirmDialog({ title: t('데이터 수정'), message: `${t('저장하면 서버에 반영됩니다.')}\n${editSummary(diff)}`, confirmLabel: t('저장'), destructive: diff.deleted > 0 })) return;
    setBusy(true);
    setError(null);
    try {
      const result = await applyTableEdits(conuid, objectName, schema, diff.rows);
      toast.success(t('{0}개 행을 반영했습니다.', result.updated + result.inserted + result.deleted));
      // 행 식별자가 바뀌는 DB(PostgreSQL ctid)가 있고 추가한 행도 보여야 해서 반영한 뒤에는 다시 읽는다
      await load(whereRef.current);
    } catch (e) {
      const item = e instanceof ApiError ? (e.body?.item as NotSingleRow | null | undefined) : null;
      const ref = typeof item?.rowIndex === 'number' ? diff.refs[item.rowIndex] : undefined;
      if (item?.reason === 'NOT_SINGLE_ROW' && ref) {
        // 삭제 표시한 행도 표에 남아 있어 화면의 행 번호로 알린다
        gridRef.current?.grid?.selectRowById(ref.key, {} as never);
        setError(ref.action === 'INSERT'
          ? t('{0}번째 행을 넣지 못해 모두 되돌렸습니다.', ref.no)
          : notSingleRowMessage(ref.no, item.affected ?? 0));
      } else {
        setError(`${t('반영하지 못해 모두 되돌렸습니다.')}\n${(e as Error).message}`);
      }
    } finally {
      setBusy(false);
    }
  };

  if (!objectName) return null;

  // 조회 중에도 그리드는 그대로 둔다(툴바에 적은 조건이 남아야 한다)
  const ready = Boolean(info?.editable) && data.columns.length > 0;

  return (
    <Dialog
      open
      title={t('데이터 수정 : {0}', objectName)}
      onClose={() => void close()}
      // 처음부터 화면 높이에 맞춰 크게 연다(불러오는 동안에도 같은 크기)
      className="h-full max-w-6xl"
      footer={(
        <>
          <Button variant="outline" onClick={() => void reload()} disabled={loading || busy}>
            <RefreshCw />
            {t('다시 조회')}
          </Button>
          <Button variant="outline" onClick={revert} disabled={!ready || busy || loading}>
            <Undo2 />
            {t('되돌리기')}
          </Button>
          <Button onClick={() => void save()} disabled={!ready || busy || loading}>
            {total > 0 ? t('저장 ({0}행)', total) : t('저장')}
          </Button>
          <Button variant="outline" onClick={() => void close()} disabled={busy}>{t('닫기')}</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-2">
        {info?.editable && (
          <p className={cn('text-xs', info.keyType === 'ALL' ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
            {keyTypeMessage(info)}
            {' '}
            {t('한 번에 {0}행씩 읽고, 표를 끝까지 내리면 다음 행을 이어 읽습니다. 칸을 두 번 눌러 값을 고치세요. 행 앞의 연필은 폼으로 수정, 휴지통은 삭제 표시(다시 누르면 취소)입니다. * 표시는 필수 입력입니다.', limit)}
            {data.columns.some((column) => column.longText) && ` ${t('긴 글(CLOB 등)은 칸을 두 번 누르면 편집기로 열립니다.')}`}
            {total > 0 && <span className="ml-2 font-medium text-foreground">{editSummary(counts)}</span>}
          </p>
        )}
        {error && <FormAlert type="error"><span className="whitespace-pre-line">{error}</span></FormAlert>}
        {loading && <p className="text-sm text-muted-foreground">{t('불러오는 중…')}</p>}
        {ready && (
          <div ref={regionRef} role="region" aria-label={t('수정할 데이터')} onMouseOver={showIconTitle} onWheel={loadMoreAtEnd}>
            <DaraGrid
              ref={gridRef}
              items={gridItems}
              fields={fields}
              style={{ height: gridHeight }}
              gridStyle={WORKSPACE_GRID_STYLE}
              options={gridOptions}
              onItemsChange={(items) => refreshCounts(items as GridItem[])}
            />
            <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground" aria-live="polite">
              <span>{hasMore ? t('{0}행을 읽었습니다.', data.rows.length) : t('{0}행을 모두 읽었습니다.', data.rows.length)}</span>
              {hasMore && (
                <button type="button" className="underline underline-offset-2 hover:text-foreground disabled:opacity-50" disabled={loadingMore || busy} onClick={() => void loadMore()}>
                  {loadingMore ? t('읽는 중…') : t('다음 {0}행 읽기', limit)}
                </button>
              )}
            </p>
          </div>
        )}
      </div>
      {form && (
        <Dialog
          open
          title={form.mode === 'add' ? t('행 추가 : {0}', objectName) : t('행 보기 : {0}', objectName)}
          onClose={() => setForm(null)}
          className="max-w-xl"
          footer={(
            <>
              <Button onClick={applyForm}>{form.mode === 'add' ? t('추가') : t('적용')}</Button>
              <Button variant="outline" onClick={() => setForm(null)}>{t('취소')}</Button>
            </>
          )}
        >
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">
              {form.mode === 'add'
                ? t('* 표시는 필수 입력입니다. 비워 둔 칸은 DB 의 기본값이 들어갑니다. 추가한 행은 저장을 눌러야 서버에 반영됩니다.')
                : t('* 표시는 필수 입력입니다. 값을 고쳐 적용하면 표에 들어갑니다. 저장을 눌러야 서버에 반영됩니다.')}
            </p>
            {formError && <FormAlert type="error">{formError}</FormAlert>}
            {data.columns.some(usesEditor) && (
              <div className="flex flex-wrap items-center gap-1 text-xs" role="group" aria-label={t('편집기로 열기')}>
                <span className="text-muted-foreground">{t('편집기로 열기')}</span>
                {data.columns.map((column, index) => (usesEditor(column)
                  ? <Button key={column.name} size="sm" variant="outline" onClick={() => openFormEditor(index)} aria-label={t('{0} 편집기로 열기', column.name)}>{column.name}</Button>
                  : null))}
              </div>
            )}
            <div className="max-h-[55vh] overflow-auto pr-1">
              <DaraFormView key={`${form.mode}-${form.key ?? ''}`} ref={formRef} fields={formFields} initialValues={form.values} onSubmit={applyForm} aria-label={form.mode === 'add' ? t('추가할 행 입력') : t('행 입력')} />
            </div>
          </div>
        </Dialog>
      )}
      {longText && (
        <LongTextEditorDialog
          name={data.columns[longText.index]?.name ?? ''}
          typeName={data.columns[longText.index]?.typeName}
          value={longText.value}
          onApply={applyLongText}
          onClose={() => setLongText(null)}
        />
      )}
    </Dialog>
  );
}
