import type { SqlResult } from '@/pages/database/workspace/apis';
import type { TableEditInfo } from '@/pages/database/workspace/apis/tools';
import type { GridItem } from '@/pages/database/workspace/tools/tableDataEdit';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useImperativeHandle, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/http/api-result';
import { appendEditRows, appendWhereColumn, diffGridItems, editSummary, fieldOf, keepLongText, newGridItem, previewLongText, toEditData, toGridItems, withWhere } from '@/pages/database/workspace/tools/tableDataEdit';
import { TableDataEditDialog } from '@/pages/database/workspace/tools/TableDataEditDialog';

const mocks = vi.hoisted(() => ({
  fetchTableEditInfo: vi.fn(),
  applyTableEdits: vi.fn(),
  executeSql: vi.fn(),
  confirmDialog: vi.fn(),
}));

vi.mock('@/pages/database/workspace/apis/tools', () => ({ fetchTableEditInfo: mocks.fetchTableEditInfo, applyTableEdits: mocks.applyTableEdits }));
vi.mock('@/pages/database/workspace/apis', () => ({ executeSql: mocks.executeSql }));
/** 테스트에서 그리드를 다루는 손잡이(칸 고치기, 행 고르기) */
const gridCtl: { status?: (key: string) => string | undefined; options?: Record<string, unknown>; dblClick?: (key: string, field: string) => void; edit?: (key: string, field: string, value: string) => void; select?: (key: string) => void; items?: () => GridItem[] } = {};

interface FakeGridProps {
  ref?: React.Ref<unknown>;
  items: GridItem[];
  fields: { name: string; label: string; headerHelp?: string; editable?: boolean; cellClassName?: string | ((info: { item: GridItem }) => string); renderer?: { type?: string; click?: (info: { item: GridItem }) => void } }[];
  options: { rowIdField: string; body?: { cellDblClick?: (info: { item?: GridItem; field?: { name?: string } }) => void }; toolbar: { items: { children: { name: string; label: string; renderer?: unknown; click?: () => void; search?: () => unknown }[] }[][] } };
  onItemsChange?: (items: GridItem[]) => void;
}

// happy-dom 에서는 실제 그리드가 그려지지 않는다. 창이 쓰는 그리드 API 만 흉내 낸다(실제 그리드는 브라우저에서 확인)
vi.mock('@daracl/grid-react', () => ({
  DaraGrid: ({ ref, items, fields, options, onItemsChange }: FakeGridProps) => {
    const [rows, setRows] = useState(items);
    const [source, setSource] = useState(items);
    const live = useRef(items);
    const selected = useRef<string[]>([]);
    // 그리드의 soft 삭제 : 삭제 표시한 행의 키
    const deleted = useRef(new Set<string>());
    const whereInput = useRef<HTMLInputElement>(null);
    const idField = options.rowIdField;
    const put = (next: GridItem[], notify = true) => {
      live.current = next;
      setRows(next);
      if (notify) onItemsChange?.(next);
    };
    // 조회한 값이 바뀌면 다시 채운다
    if (source !== items) {
      setSource(items);
      live.current = items;
      setRows(items);
      selected.current = [];
      deleted.current = new Set();
    }
    const grid = {
      getAllItems: () => live.current,
      createItem: (item: GridItem) => put([...live.current, item]),
      // 조회한 행으로 붙인다(상태 R). rowId + before 면 그 행 앞에 넣는다
      addItems: (added: GridItem[], opts?: { rowId?: string; position?: string }) => {
        const at = opts?.rowId && opts.position === 'before' ? live.current.findIndex((item) => item[idField] === opts.rowId) : -1;
        put(at < 0 ? [...live.current, ...added] : [...live.current.slice(0, at), ...added, ...live.current.slice(at)]);
      },
      removeItems: (ids: string[]) => {
        selected.current = [];
        // deleteMode 'soft' + softDeleteNewRows false : 추가한 행(n…)만 표에서 빼고 나머지는 삭제 표시만 한다
        const soft = (options as { deleteMode?: string }).deleteMode === 'soft';
        ids.filter((id) => soft && !id.startsWith('n')).forEach((id) => deleted.current.add(id));
        put(live.current.filter((item) => !ids.includes(String(item[idField])) || deleted.current.has(String(item[idField]))).map((item) => ({ ...item })));
      },
      restoreItems: (ids: string[]) => {
        ids.forEach((id) => deleted.current.delete(id));
        put(live.current.map((item) => ({ ...item })));
        return ids;
      },
      getItemStatus: (id: string) => (deleted.current.has(id) ? 'D' : id.startsWith('n') ? 'C' : 'R'),
      updateItems: (changes: GridItem[]) => put(live.current.map((item) => ({ ...item, ...changes.find((change) => change[idField] === item[idField]) }))),
      setItems: (next: GridItem[]) => {
        deleted.current = new Set();
        put(next, false);
      },
      selectRowById: (id: string) => {
        selected.current = [id];
      },
      getSelectedRowIds: () => selected.current,
      getItemById: (id: string) => live.current.find((item) => item[idField] === id),
      getToolbarValues: () => ({ where: whereInput.current?.value ?? '' }),
      setToolbarValues: (values: { where?: string }) => {
        if (whereInput.current) whereInput.current.value = values.where ?? '';
      },
    };
    useImperativeHandle(ref, () => ({ grid }));
    gridCtl.edit = (key, field, value) => put(live.current.map((item) => (item[idField] === key ? { ...item, [field]: value } : item)));
    gridCtl.select = (key) => grid.selectRowById(key);
    gridCtl.dblClick = (key, field) => options.body?.cellDblClick?.({ item: grid.getItemById(key), field: { name: field } });
    gridCtl.items = () => live.current;
    gridCtl.status = (key) => grid.getItemStatus(key);
    gridCtl.options = options as unknown as Record<string, unknown>;
    return (
      <div>
        {options.toolbar.items.flat().flatMap((layout) => layout.children).map((button) => (button.renderer === 'search'
          ? (
              <span key={button.name}>
                <input ref={whereInput} aria-label={button.label} />
                <button type="button" onClick={() => button.search?.()}>{`${button.label} 조회`}</button>
              </span>
            )
          : <button key={button.name} type="button" onClick={button.click}>{button.label}</button>))}
        <table>
          <thead>
            <tr>
              {fields.map((field) => (
                <th key={field.name}>
                  {field.label}
                  {/* 머리글 help : 누르면 options.header.help.click 을 부른다 */}
                  {field.headerHelp ? <button type="button" onClick={() => (options as unknown as { header?: { help?: { click?: (info: { field: { name: string } }) => void } } }).header?.help?.click?.({ field: { name: field.name } })}>{`${field.label} help`}</button> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={String(row[idField])} data-row={String(row[idField])}>
                {fields.map((field) => (
                  <td key={field.name} className={typeof field.cellClassName === 'function' ? field.cellClassName({ item: row }) : field.cellClassName}>
                    {field.renderer?.type === 'button'
                      ? <button type="button" aria-label={`${String(row[idField])} ${String(row[field.name])}`} onClick={() => field.renderer?.click?.({ item: row })}>{String(row[field.name])}</button>
                      : String(row[field.name] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  },
}));
// Monaco 는 띄우지 않고 여러 줄 입력칸으로 흉내 낸다
vi.mock('@/common/components/SqlEditor/LazyCodeViewer', () => ({
  LazyCodeViewer: ({ value, label, onChange }: { value: string; label: string; onChange?: (value: string) => void }) => <textarea aria-label={label} value={value} onChange={(event) => onChange?.(event.target.value)} />,
}));
vi.mock('@/common/components/ConfirmDialog', () => ({ confirmDialog: mocks.confirmDialog }));

const ROWID_INFO: TableEditInfo = {
  schema: 'PUBLIC',
  tableName: 'T1',
  keyType: 'ROWID',
  keyColumns: [],
  columns: [
    { name: 'ID', typeCode: 4, typeName: 'INTEGER', editable: true, primaryKey: true, required: true },
    { name: 'NAME', typeCode: 12, typeName: 'VARCHAR', editable: true, primaryKey: false },
    { name: 'MEMO', typeCode: 2005, typeName: 'CLOB', editable: false, primaryKey: false },
  ],
  selectSql: 'SELECT t._ROWID_ AS VSQL_ROWID, t.* FROM "PUBLIC"."T1" t',
  rowIdColumn: 'VSQL_ROWID',
  editable: true,
};

const RESULT: SqlResult = {
  column: [
    { no: 0, label: 'VSQL_ROWID', key: 'A' },
    { no: 1, label: 'ID', key: 'B', number: true },
    { no: 2, label: 'NAME', key: 'C' },
    { no: 3, label: 'MEMO', key: 'D', lob: true },
  ],
  data: [
    { A: 11, B: 1, C: 'one', D: 'm' },
    { A: 12, B: 2, C: null, D: null },
    { A: 13, B: 3, C: 'three', D: null },
  ],
};

describe('데이터 수정 : 값 처리', () => {
  it('행 식별자 컬럼은 화면 컬럼에서 빼고 행마다 따로 둔다', () => {
    const data = toEditData(ROWID_INFO, RESULT);
    expect(data.columns.map((column) => column.name)).toEqual(['ID', 'NAME', 'MEMO']);
    expect(data.columns.map((column) => column.editable)).toEqual([true, true, false]);
    expect(data.columns.map((column) => column.required)).toEqual([true, false, false]);
    expect(data.rows[0]).toEqual({ rowId: '11', original: { ID: 1, NAME: 'one', MEMO: 'm' } });
    expect(data.rows[1].original.NAME).toBeNull();
  });

  it('글 LOB(CLOB, TEXT)은 고칠 수 있는 긴 글 컬럼이고 이진 LOB 은 고칠 수 없다', () => {
    const info: TableEditInfo = {
      ...ROWID_INFO,
      columns: [
        { name: 'ID', typeCode: 4, typeName: 'INTEGER', editable: true, primaryKey: true, required: true },
        { name: 'MEMO', typeCode: 2005, typeName: 'CLOB', editable: true, primaryKey: false, required: true, longText: true },
        { name: 'NOTE', typeCode: 12, typeName: 'text', editable: true, primaryKey: false },
        { name: 'BIN', typeCode: 2004, typeName: 'BLOB', editable: false, primaryKey: false },
        { name: 'RAWDATA', typeCode: 1111, typeName: 'BFILE', editable: true, primaryKey: false },
      ],
    };
    const result: SqlResult = {
      column: [
        { no: 0, label: 'VSQL_ROWID', key: 'A' },
        { no: 1, label: 'ID', key: 'B', number: true },
        { no: 2, label: 'MEMO', key: 'C', lob: true },
        { no: 3, label: 'NOTE', key: 'D', lob: true },
        { no: 4, label: 'BIN', key: 'E', lob: true },
        { no: 5, label: 'RAWDATA', key: 'F', lob: true },
      ],
      data: [{ A: 1, B: 1, C: 'line1\r\nline2', D: 'n', E: '[BLOB]', F: '[BFILE]' }],
    };
    const data = toEditData(info, result);
    expect(data.columns.map((column) => column.editable)).toEqual([true, true, true, false, false]);
    expect(data.columns.map((column) => column.longText)).toEqual([false, true, true, false, false]);
    expect(data.columns.map((column) => column.required)).toEqual([true, true, false, false, false]);

    // 고친 긴 글만 보낸다
    const items = toGridItems(data);
    expect(diffGridItems(data, items).rows).toEqual([]);
    items[0][fieldOf(1)] = 'changed';
    expect(diffGridItems(data, items).rows.map((row) => row.values)).toEqual([{ MEMO: 'changed' }]);

    // 폼의 입력칸이 줄바꿈 표기만 바꾼 값은 원래 값을 그대로 둔다
    expect(keepLongText('line1\r\nline2', 'line1\nline2')).toBe('line1\r\nline2');
    expect(keepLongText('line1\r\nline2', 'line1\nline2!')).toBe('line1\nline2!');
    expect(keepLongText(null, '')).toBe('');

    // 폼에는 앞 2000 자만 보인다
    expect(previewLongText('short')).toBe('short');
    expect(previewLongText(null)).toBe('');
    const long = 'x'.repeat(2500);
    expect(previewLongText(long).startsWith(`${'x'.repeat(2000)}\n… `)).toBe(true);
    expect(previewLongText(long)).toContain('2500');
    expect(previewLongText(long).length).toBeLessThan(2100);
  });

  it('행 식별자가 없는 방식이면 rowId 는 null 이다', () => {
    const info: TableEditInfo = { ...ROWID_INFO, keyType: 'PK', keyColumns: ['ID'], rowIdColumn: null };
    const data = toEditData(info, { column: RESULT.column!.slice(1), data: RESULT.data });
    expect(data.rows.map((row) => row.rowId)).toEqual([null, null, null]);
  });

  it('그리드 행 : 조회한 행은 r{순번}, null 은 빈 칸. 추가한 행은 n{순번}', () => {
    const data = toEditData(ROWID_INFO, RESULT);
    expect(toGridItems(data)[1]).toEqual({ vsqlRow: 'r1', vsqlEdit: '수정', vsqlDelete: '삭제', f0: '2', f1: '', f2: '' });
    // 고칠 수 없는 컬럼(MEMO)의 값은 넣지 않는다
    expect(newGridItem(data, 1, { f0: 5, f2: 'memo' })).toEqual({ vsqlRow: 'n1', vsqlEdit: '수정', vsqlDelete: '삭제', f0: '5', f1: '', f2: '' });
  });

  it('그리드의 현재 행과 조회한 값을 비교한다 : 삭제 / 수정은 조회 순서대로, 추가는 그 뒤', () => {
    const data = toEditData(ROWID_INFO, RESULT);
    const items = toGridItems(data);
    const current = [
      { ...items[0], f1: '' }, // 비우면 NULL 로
      // 두 번째 행은 표에서 뺐다
      { ...items[2], f1: 'x', f2: '고칠 수 없는 컬럼은 보내지 않는다' },
      newGridItem(data, 1), // 아무것도 적지 않은 행은 보내지 않는다
      newGridItem(data, 2, { f0: '9', f1: 'new' }),
      newGridItem(data, 3, { f1: '필수 없음' }),
    ];
    const diff = diffGridItems(data, current);
    expect(diff.rows.map((row) => row.action)).toEqual(['UPDATE', 'DELETE', 'UPDATE', 'INSERT', 'INSERT']);
    // 화면의 행 번호. 삭제한 행(두 번째)은 처음 조회한 번호
    expect(diff.refs.map((ref) => ref.no)).toEqual([1, 2, 2, 4, 5]);
    expect(diff.rows[0]).toEqual({ action: 'UPDATE', rowId: '11', original: { ID: 1, NAME: 'one', MEMO: 'm' }, values: { NAME: null } });
    expect(diff.rows[1]).toEqual({ action: 'DELETE', rowId: '12', original: { ID: 2, NAME: null, MEMO: null }, values: {} });
    expect(diff.rows[2].values).toEqual({ NAME: 'x' });
    expect(diff.rows[3]).toEqual({ action: 'INSERT', rowId: null, original: {}, values: { ID: '9', NAME: 'new' } });
    expect({ updated: diff.updated, inserted: diff.inserted, deleted: diff.deleted }).toEqual({ updated: 2, inserted: 2, deleted: 1 });
    expect(editSummary(diff)).toBe('추가 2행, 수정 2행, 삭제 1행');
    // 필수(ID)가 빠진 추가 행
    expect(diff.missing).toEqual([{ ref: { key: 'n3', no: 5, action: 'INSERT' }, columns: ['ID'] }]);
  });

  it('삭제 표시한 행은 표에 남아 있어도 삭제로 보낸다(고친 칸은 보내지 않는다). 번호는 화면의 행 번호', () => {
    const data = toEditData(ROWID_INFO, RESULT);
    const items = toGridItems(data);
    const current = [items[0], { ...items[1], f1: 'x' }, items[2]];
    const diff = diffGridItems(data, current, new Set(['r1']));
    expect(diff.rows).toEqual([{ action: 'DELETE', rowId: '12', original: { ID: 2, NAME: null, MEMO: null }, values: {} }]);
    expect(diff.refs).toEqual([{ key: 'r1', no: 2, action: 'DELETE' }]);
    expect(diff.deleted).toBe(1);
  });

  it('이어 읽은 행은 뒤에 붙이고, 이미 읽은 행(같은 행 식별자 / 같은 값)은 뺀다', () => {
    const data = toEditData(ROWID_INFO, RESULT);
    const merged = appendEditRows(data, [
      { rowId: '13', original: { ID: 3, NAME: 'three', MEMO: null } },
      { rowId: '14', original: { ID: 4, NAME: 'four', MEMO: null } },
    ]);
    expect(merged.rows.map((row) => row.rowId)).toEqual(['11', '12', '13', '14']);
    expect(merged.columns).toBe(data.columns);
    expect(toGridItems(merged).at(-1)).toMatchObject({ vsqlRow: 'r3', f0: '4', f1: 'four' });
    // 붙일 행이 없으면 그대로
    expect(appendEditRows(data, [{ rowId: '11', original: {} }])).toBe(data);
    // 행 식별자가 없으면 조회한 값으로 같은 행인지 본다
    const noId = { columns: data.columns, rows: [{ rowId: null, original: { ID: 1 } }] };
    expect(appendEditRows(noId, [{ rowId: null, original: { ID: 1 } }, { rowId: null, original: { ID: 2 } }]).rows).toHaveLength(2);
  });

  it('조회 조건에 컬럼 이름 넣기 : 끝에 붙이고, 앞에 글자가 있으면 한 칸 띄운다', () => {
    expect(appendWhereColumn('', 'ID')).toBe('ID');
    expect(appendWhereColumn('ID > 1 and', 'NAME')).toBe('ID > 1 and NAME');
    expect(appendWhereColumn('ID > 1 and ', 'NAME')).toBe('ID > 1 and NAME');
    expect(appendWhereColumn('ID > 1', '')).toBe('ID > 1');
  });

  it('조회 조건 : 앞의 WHERE 와 끝의 ; 는 떼고 붙인다. 비어 있으면 그대로', () => {
    expect(withWhere('SELECT t.* FROM T1 t', '')).toBe('SELECT t.* FROM T1 t');
    expect(withWhere('SELECT t.* FROM T1 t', '  ')).toBe('SELECT t.* FROM T1 t');
    expect(withWhere('SELECT t.* FROM T1 t', 'id > 10')).toBe('SELECT t.* FROM T1 t WHERE id > 10');
    expect(withWhere('SELECT t.* FROM T1 t', ' Where name = \'a\' ; ')).toBe('SELECT t.* FROM T1 t WHERE name = \'a\'');
  });

  it('바꾸지 않았으면 보낼 것이 없다', () => {
    const data = toEditData(ROWID_INFO, RESULT);
    expect(diffGridItems(data, toGridItems(data)).rows).toEqual([]);
  });

  it('조회 결과에 컬럼이 없으면 서버가 준 컬럼으로 표를 만든다(빈 테이블에 행 추가)', () => {
    const data = toEditData(ROWID_INFO, undefined);
    expect(data.columns.map((column) => column.name)).toEqual(['ID', 'NAME', 'MEMO']);
    expect(data.rows).toEqual([]);
  });
});

describe('데이터 수정 창', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.fetchTableEditInfo.mockResolvedValue(ROWID_INFO);
    mocks.executeSql.mockResolvedValue([RESULT]);
  });
  afterEach(cleanup);

  const open = async () => {
    render(<TableDataEditDialog conuid="c1" objectName="T1" schema="PUBLIC" limit={100} onClose={() => {}} />);
    await screen.findByRole('button', { name: '행 추가' });
  };
  /** 그리드의 칸을 고친다 */
  const edit = (key: string, field: string, value: string) => act(() => gridCtl.edit!(key, field, value));
  /** 추가한 행의 고유 값 */
  const addedKeys = () => gridCtl.items!().map((item) => String(item.vsqlRow)).filter((key) => key.startsWith('n'));

  it('서버가 준 조회 SQL 로 읽고, 필수 / PK 를 머리글에 표시한다', async () => {
    await open();
    expect(mocks.executeSql).toHaveBeenCalledWith('c1', expect.objectContaining({ sql: ROWID_INFO.selectSql, limit: 100, schema: 'PUBLIC' }));
    expect(screen.getByText('ID * (PK)')).toBeTruthy();
    expect(screen.getByText('NAME')).toBeTruthy();
    expect(screen.queryByText('VSQL_ROWID')).toBeNull();
    // 툴바 : 행 추가, 폼으로 추가. 행마다 맨 앞에 수정 / 삭제 버튼
    ['행 추가', '폼으로 추가', 'r0 수정', 'r0 삭제', 'r2 수정', 'r2 삭제'].forEach((name) => expect(screen.getByRole('button', { name })).toBeTruthy());
    expect(screen.queryByRole('button', { name: '폼으로 보기' })).toBeNull();
    // 아이콘 버튼에 마우스를 올리면 툴팁(title)이 붙는다
    const editCell = screen.getByRole('button', { name: 'r0 수정' }).closest('td')!;
    expect(editCell.title).toBe('');
    fireEvent.mouseOver(screen.getByRole('button', { name: 'r0 수정' }));
    expect(editCell.title).toBe('수정');
    fireEvent.mouseOver(screen.getByRole('button', { name: 'r1 삭제' }));
    expect(screen.getByRole('button', { name: 'r1 삭제' }).closest('td')!.title).toBe('삭제');
  });

  it('바꾼 것이 없으면 묻지 않고 보내지 않는다', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(mocks.confirmDialog).not.toHaveBeenCalled());
    expect(mocks.applyTableEdits).not.toHaveBeenCalled();
  });

  it('저장을 누르면 "저장하면 서버에 반영됩니다." 를 묻고, 취소하면 보내지 않는다', async () => {
    mocks.confirmDialog.mockResolvedValue(false);
    await open();
    edit('r0', 'f1', 'changed');
    fireEvent.click(screen.getByRole('button', { name: '저장 (1행)' }));

    await waitFor(() => expect(mocks.confirmDialog).toHaveBeenCalled());
    expect(mocks.confirmDialog.mock.calls[0][0].message).toContain('저장하면 서버에 반영됩니다.');
    expect(mocks.applyTableEdits).not.toHaveBeenCalled();
  });

  it('확인하면 바꾼 행만 보내고 다시 조회한다', async () => {
    mocks.confirmDialog.mockResolvedValue(true);
    mocks.applyTableEdits.mockResolvedValue({ updated: 1, inserted: 0, deleted: 0 });
    await open();
    edit('r1', 'f1', 'two');
    fireEvent.click(screen.getByRole('button', { name: '저장 (1행)' }));

    await waitFor(() => expect(mocks.applyTableEdits).toHaveBeenCalled());
    expect(mocks.applyTableEdits).toHaveBeenCalledWith('c1', 'T1', 'PUBLIC', [{ action: 'UPDATE', rowId: '12', original: { ID: 2, NAME: null, MEMO: null }, values: { NAME: 'two' } }]);
    await waitFor(() => expect(mocks.executeSql).toHaveBeenCalledTimes(2));
  });

  it('조회한 값으로 다시 고치면 바꾼 행에서 빠지고, 되돌리기는 모두 버린다', async () => {
    await open();
    edit('r0', 'f1', 'x');
    expect(screen.getByRole('button', { name: '저장 (1행)' })).toBeTruthy();
    edit('r0', 'f1', 'one');
    expect(screen.getByRole('button', { name: '저장' })).toBeTruthy();

    edit('r0', 'f1', 'y');
    fireEvent.click(screen.getByRole('button', { name: '행 추가' }));
    fireEvent.click(screen.getByRole('button', { name: '되돌리기' }));
    expect(screen.getByRole('button', { name: '저장' })).toBeTruthy();
    expect(gridCtl.items!().map((item) => item.vsqlRow)).toEqual(['r0', 'r1', 'r2']);
  });

  it('한 건이 아니어서 되돌린 경우 화면의 행 번호로 알려주고 고친 값은 남긴다', async () => {
    mocks.confirmDialog.mockResolvedValue(true);
    mocks.applyTableEdits.mockRejectedValue(new ApiError('row 1 : 2 rows affected', { resultCode: 10000 }, { item: { reason: 'NOT_SINGLE_ROW', rowIndex: 0, affected: 2 } }));
    await open();
    edit('r2', 'f1', 'dup');
    fireEvent.click(screen.getByRole('button', { name: '저장 (1행)' }));

    expect(await screen.findByText('3번째 행 : 같은 조건의 행이 2건입니다. 한 건만 수정할 수 있어 모두 되돌렸습니다.')).toBeTruthy();
    expect(screen.getByRole('button', { name: '저장 (1행)' })).toBeTruthy();
    expect(mocks.executeSql).toHaveBeenCalledTimes(1);
  });

  it('툴바의 행 추가, 행 앞의 삭제 버튼 : 조회한 행은 표에 남기고 삭제 표시만 한다. 추가한 행과 삭제를 함께 보낸다', async () => {
    mocks.confirmDialog.mockResolvedValue(true);
    mocks.applyTableEdits.mockResolvedValue({ updated: 0, inserted: 1, deleted: 1 });
    await open();

    fireEvent.click(screen.getByRole('button', { name: '행 추가' }));
    const [key] = addedKeys();
    edit(key, 'f0', '7');
    edit(key, 'f1', 'seven');

    // 조회한 행 : 표에 남고 삭제 표시가 붙는다. 다시 누르면 풀린다
    fireEvent.click(screen.getByRole('button', { name: 'r2 삭제' }));
    expect(gridCtl.items!().map((item) => item.vsqlRow)).toEqual(['r0', 'r1', 'r2', key]);
    // 삭제 표시는 그리드의 soft 삭제에 맡긴다(추가한 행은 바로 뺀다). 삭제 표시한 행에서도 삭제 버튼은 눌린다
    expect(gridCtl.options).toMatchObject({ deleteMode: 'soft', softDeleteNewRows: false, selectionMode: 'multiCell' });
    expect(gridCtl.status!('r2')).toBe('D');
    expect(gridCtl.status!('r1')).toBe('R');
    expect(screen.getByRole('button', { name: '저장 (2행)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'r2 삭제' }));
    expect(gridCtl.status!('r2')).toBe('R');
    expect(screen.getByRole('button', { name: '저장 (1행)' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'r2 삭제' }));

    // 추가한 행은 DB 에 없으므로 표에서 바로 뺀다
    fireEvent.click(screen.getByRole('button', { name: '행 추가' }));
    const extra = addedKeys()[1];
    fireEvent.click(screen.getByRole('button', { name: `${extra} 삭제` }));
    expect(gridCtl.items!().map((item) => item.vsqlRow)).toEqual(['r0', 'r1', 'r2', key]);

    fireEvent.click(screen.getByRole('button', { name: '저장 (2행)' }));
    await waitFor(() => expect(mocks.applyTableEdits).toHaveBeenCalled());
    expect(mocks.confirmDialog.mock.calls[0][0].message).toBe('저장하면 서버에 반영됩니다.\n추가 1행, 삭제 1행');
    expect(mocks.confirmDialog.mock.calls[0][0].destructive).toBe(true);
    expect(mocks.applyTableEdits.mock.calls[0][3]).toEqual([
      { action: 'DELETE', rowId: '13', original: { ID: 3, NAME: 'three', MEMO: null }, values: {} },
      { action: 'INSERT', rowId: null, original: {}, values: { ID: '7', NAME: 'seven' } },
    ]);
  });

  it('폼으로 추가 : 필수를 적어야 표에 들어간다', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: '폼으로 추가' }));
    const form = await screen.findByRole('form', { name: '추가할 행 입력' });

    // 필수(ID)를 적지 않으면 추가하지 않는다
    fireEvent.click(screen.getByRole('button', { name: '추가' }));
    expect(addedKeys()).toEqual([]);
    expect(screen.getByRole('form', { name: '추가할 행 입력' })).toBeTruthy();

    // 고칠 수 없는 컬럼(MEMO)은 폼에 없다
    const inputs = form.querySelectorAll<HTMLInputElement>('input[type=text], input:not([type])');
    expect(inputs.length).toBe(2);
    fireEvent.input(inputs[0], { target: { value: '8' } });
    fireEvent.change(inputs[0], { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: '추가' }));

    await waitFor(() => expect(screen.queryByRole('form', { name: '추가할 행 입력' })).toBeNull());
    expect(gridCtl.items!().at(-1)).toEqual({ vsqlRow: 'n1', vsqlEdit: '수정', vsqlDelete: '삭제', f0: '8', f1: '', f2: '' });
    expect(screen.getByRole('button', { name: '저장 (1행)' })).toBeTruthy();
  });

  it('행 앞의 수정 버튼 : 그 행을 폼으로 열고, 고쳐서 적용하면 표에 들어간다', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'r0 수정' }));
    const form = await screen.findByRole('form', { name: '행 입력' });
    // 모든 컬럼을 보여주고 고칠 수 없는 컬럼(MEMO)은 잠근다
    const inputs = form.querySelectorAll<HTMLInputElement>('input[type=text], input:not([type])');
    expect([...inputs].map((input) => input.value)).toEqual(['1', 'one', 'm']);
    expect([...inputs].map((input) => input.hasAttribute('disabled'))).toEqual([false, false, true]);

    // 필수(ID)는 수정 폼에도 표시하고, 비우면 적용하지 않는다
    expect(form.querySelectorAll('.required').length).toBeGreaterThan(0);
    fireEvent.input(inputs[0], { target: { value: '' } });
    fireEvent.change(inputs[0], { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: '적용' }));
    expect(screen.getByRole('form', { name: '행 입력' })).toBeTruthy();
    expect(gridCtl.items!()[0].f0).toBe('1');
    fireEvent.input(inputs[0], { target: { value: '1' } });
    fireEvent.change(inputs[0], { target: { value: '1' } });

    fireEvent.input(inputs[1], { target: { value: 'uno' } });
    fireEvent.change(inputs[1], { target: { value: 'uno' } });
    fireEvent.click(screen.getByRole('button', { name: '적용' }));

    await waitFor(() => expect(screen.queryByRole('form', { name: '행 입력' })).toBeNull());
    expect(gridCtl.items!()[0]).toEqual({ vsqlRow: 'r0', vsqlEdit: '수정', vsqlDelete: '삭제', f0: '1', f1: 'uno', f2: 'm' });
    expect(screen.getByRole('button', { name: '저장 (1행)' })).toBeTruthy();
  });

  it('긴 글(CLOB) 칸을 두 번 누르면 편집기로 열고, 적용하면 표에 들어간다. 폼에서도 편집기로 연다', async () => {
    mocks.fetchTableEditInfo.mockResolvedValue({ ...ROWID_INFO, columns: ROWID_INFO.columns.map((column) => (column.name === 'MEMO' ? { ...column, editable: true, longText: true } : column)) });
    await open();
    // 일반 칸은 편집기를 열지 않는다
    act(() => gridCtl.dblClick!('r0', 'f1'));
    expect(screen.queryByRole('textbox', { name: 'NAME 편집' })).toBeNull();

    act(() => gridCtl.dblClick!('r0', 'f2'));
    const editor = await screen.findByRole('textbox', { name: 'MEMO 편집' });
    expect((editor as HTMLTextAreaElement).value).toBe('m');
    // 내용이 JSON 이면 정렬할 수 있다
    fireEvent.change(editor, { target: { value: '{"a":1}' } });
    fireEvent.click(screen.getByRole('button', { name: 'JSON 정렬' }));
    expect((screen.getByRole('textbox', { name: 'MEMO 편집' }) as HTMLTextAreaElement).value).toBe('{\n  "a": 1\n}');
    fireEvent.click(screen.getAllByRole('button', { name: '적용' }).at(-1) as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'MEMO 편집' })).toBeNull());
    expect(gridCtl.items!()[0].f2).toBe('{\n  "a": 1\n}');
    expect(screen.getByRole('button', { name: '저장 (1행)' })).toBeTruthy();

    // 편집기가 줄바꿈을 CRLF 로 돌려줘도 원래 값의 표기(LF)로 넣는다
    act(() => gridCtl.dblClick!('r0', 'f2'));
    fireEvent.change(await screen.findByRole('textbox', { name: 'MEMO 편집' }), { target: { value: 'a\r\nb' } });
    fireEvent.click(screen.getAllByRole('button', { name: '적용' }).at(-1) as HTMLElement);
    await waitFor(() => expect(gridCtl.items!()[0].f2).toBe('a\nb'));

    // 취소하면 표는 그대로다
    act(() => gridCtl.dblClick!('r1', 'f2'));
    fireEvent.change(await screen.findByRole('textbox', { name: 'MEMO 편집' }), { target: { value: 'x' } });
    fireEvent.click(screen.getAllByRole('button', { name: '취소' }).at(-1) as HTMLElement);
    expect(gridCtl.items!()[1].f2).toBe('');

    // 폼 : 편집기로 열어 고친 값이 폼의 칸에 들어가고, 폼을 적용하면 표에 들어간다
    fireEvent.click(screen.getByRole('button', { name: 'r2 수정' }));
    const rowForm = await screen.findByRole('form', { name: '행 입력' });
    // 폼의 긴 글 칸은 잠겨 있다(편집기로만 고친다)
    expect(rowForm.querySelector('textarea')?.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'MEMO 편집기로 열기' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'MEMO 편집' }), { target: { value: 'line1\nline2' } });
    fireEvent.click(screen.getAllByRole('button', { name: '적용' }).at(-1) as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'MEMO 편집' })).toBeNull());
    // 폼의 칸에는 고친 값(앞부분)이 보이고 여전히 잠겨 있다
    expect(rowForm.querySelector('textarea')?.value).toBe('line1\nline2');
    expect(rowForm.querySelector('textarea')?.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '적용' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: '행 입력' })).toBeNull());
    expect(gridCtl.items!()[2].f2).toBe('line1\nline2');

    // 긴 값 : 폼에는 앞부분만 보이고, 고치지 않고 적용하면 전체 값이 그대로 남는다
    const big = 'y'.repeat(3000);
    await edit('r2', 'f2', big);
    fireEvent.click(screen.getByRole('button', { name: 'r2 수정' }));
    const bigForm = await screen.findByRole('form', { name: '행 입력' });
    expect(bigForm.querySelector('textarea')?.value.length).toBeLessThan(2100);
    fireEvent.click(screen.getByRole('button', { name: '적용' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: '행 입력' })).toBeNull());
    expect(gridCtl.items!()[2].f2).toBe(big);
    expect(screen.getByRole('button', { name: '저장 (2행)' })).toBeTruthy();
  });

  it('표에 추가한 행에 필수 값이 없으면 보내지 않는다', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: '행 추가' }));
    edit(addedKeys()[0], 'f1', 'x');

    fireEvent.click(screen.getByRole('button', { name: '저장 (1행)' }));
    expect(await screen.findByText('4번째 행 : 필수 값(ID)을 입력하세요.')).toBeTruthy();
    expect(mocks.confirmDialog).not.toHaveBeenCalled();
    expect(mocks.applyTableEdits).not.toHaveBeenCalled();
  });

  it('머리글의 help 를 누르면 그 컬럼 이름이 WHERE 조건 끝에 들어간다. 아이콘 열에는 help 가 없다', async () => {
    await open();
    const where = screen.getByLabelText('WHERE') as HTMLInputElement;
    fireEvent.click(screen.getByRole('button', { name: /^ID.* help$/ }));
    expect(where.value).toBe('ID');
    // 적어 둔 조건 뒤에 붙인다
    where.value = 'ID > 1 and';
    fireEvent.click(screen.getByRole('button', { name: /^NAME.* help$/ }));
    expect(where.value).toBe('ID > 1 and NAME');
    // 데이터 컬럼에만 있다(수정 / 삭제 아이콘 열에는 없다)
    expect(screen.getAllByRole('button', { name: / help$/ })).toHaveLength(3);
    // 넣기만 하고 조회하지는 않는다
    expect(mocks.executeSql).toHaveBeenCalledTimes(1);
  });

  it('툴바의 WHERE 조건으로 다시 읽고, 다시 조회 / 저장 뒤에도 같은 조건을 쓴다', async () => {
    await open();
    const where = screen.getByRole('textbox', { name: 'WHERE' });
    fireEvent.change(where, { target: { value: 'ID > 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'WHERE 조회' }));
    await waitFor(() => expect(mocks.executeSql).toHaveBeenCalledTimes(2));
    expect(mocks.executeSql.mock.calls[1][1].sql).toBe(`${ROWID_INFO.selectSql} WHERE ID > 1`);

    fireEvent.click(screen.getByRole('button', { name: '다시 조회' }));
    await waitFor(() => expect(mocks.executeSql).toHaveBeenCalledTimes(3));
    expect(mocks.executeSql.mock.calls[2][1].sql).toBe(`${ROWID_INFO.selectSql} WHERE ID > 1`);
  });

  it('조건이 틀려 조회하지 못하면 표는 그대로 두고 알린다. 바꾼 것이 있으면 먼저 묻는다', async () => {
    await open();
    mocks.executeSql.mockRejectedValueOnce(new Error('syntax error'));
    fireEvent.change(screen.getByRole('textbox', { name: 'WHERE' }), { target: { value: 'ID >' } });
    fireEvent.click(screen.getByRole('button', { name: 'WHERE 조회' }));
    expect(await screen.findByText(/조건으로 조회하지 못했습니다\./)).toBeTruthy();
    expect(gridCtl.items!().map((item) => item.vsqlRow)).toEqual(['r0', 'r1', 'r2']);
    // 실패한 조건은 남기지 않는다 : 다시 조회는 조건 없이
    fireEvent.click(screen.getByRole('button', { name: '다시 조회' }));
    await waitFor(() => expect(mocks.executeSql).toHaveBeenCalledTimes(3));
    expect(mocks.executeSql.mock.calls[2][1].sql).toBe(ROWID_INFO.selectSql);

    mocks.confirmDialog.mockResolvedValue(false);
    edit('r0', 'f1', 'x');
    fireEvent.click(screen.getByRole('button', { name: 'WHERE 조회' }));
    await waitFor(() => expect(mocks.confirmDialog).toHaveBeenCalled());
    expect(mocks.executeSql).toHaveBeenCalledTimes(3);
  });

  it('지원하지 않는 DB 면 조회하지 않고 알린다', async () => {
    mocks.fetchTableEditInfo.mockResolvedValue({ ...ROWID_INFO, editable: false, message: 'NOT_SUPPORTED', columns: [] });
    render(<TableDataEditDialog conuid="c1" objectName="T1" schema="PUBLIC" limit={100} onClose={() => {}} />);
    expect(await screen.findByText('이 DB 는 데이터 수정을 지원하지 않습니다.')).toBeTruthy();
    expect(mocks.executeSql).not.toHaveBeenCalled();
  });

  it('이어 읽기 : 한 번에 읽는 행 수를 채웠으면 다음 행을 읽어 뒤에 붙인다. 고친 내용과 삭제 표시, 추가한 행은 그대로다', async () => {
    const page = (from: number, count: number): SqlResult => ({
      ...RESULT,
      data: Array.from({ length: count }, (_, index) => ({ A: 100 + from + index, B: from + index, C: `name${from + index}`, D: null })),
    });
    mocks.executeSql.mockReset();
    mocks.executeSql.mockResolvedValueOnce([page(1, 3)]).mockResolvedValueOnce([page(4, 3)]).mockResolvedValueOnce([page(7, 1)]);
    render(<TableDataEditDialog conuid="c1" objectName="T1" schema="PUBLIC" limit={3} onClose={() => {}} />);
    expect(await screen.findByText('3행을 읽었습니다.')).toBeTruthy();

    // 고치고, 삭제 표시하고, 행을 추가한 뒤 이어 읽는다
    edit('r0', 'f1', 'changed');
    fireEvent.click(screen.getByRole('button', { name: 'r1 삭제' }));
    fireEvent.click(screen.getByRole('button', { name: '행 추가' }));
    const [added] = addedKeys();
    fireEvent.click(screen.getByRole('button', { name: '다음 3행 읽기' }));
    expect(await screen.findByText('6행을 읽었습니다.')).toBeTruthy();
    expect(mocks.executeSql.mock.calls[1][1]).toMatchObject({ sql: ROWID_INFO.selectSql, limit: 3, offset: 3 });
    // 이어 읽은 행은 추가한 행 앞에 온다
    expect(gridCtl.items!().map((item) => item.vsqlRow)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4', 'r5', added]);
    expect(gridCtl.items!()[0].f1).toBe('changed');
    expect(gridCtl.items!()[3]).toMatchObject({ f0: '4', f1: 'name4' });
    expect(gridCtl.status!('r1')).toBe('D');
    expect(screen.getByRole('button', { name: '저장 (2행)' })).toBeTruthy();

    // 마지막 조회가 덜 차면 끝이다
    fireEvent.click(screen.getByRole('button', { name: '다음 3행 읽기' }));
    expect(await screen.findByText('7행을 모두 읽었습니다.')).toBeTruthy();
    expect(mocks.executeSql.mock.calls[2][1]).toMatchObject({ offset: 6 });
    expect(screen.queryByRole('button', { name: '다음 3행 읽기' })).toBeNull();
    // 이어 읽은 행을 고치면 그 행의 식별자로 보낸다
    edit('r6', 'f1', 'last');
    expect(screen.getByRole('button', { name: '저장 (3행)' })).toBeTruthy();
  });

  it('이어 읽기 : 한 번에 읽는 행 수보다 적게 읽었으면 더 읽지 않는다', async () => {
    await open();
    expect(screen.getByText('3행을 모두 읽었습니다.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /행 읽기$/ })).toBeNull();
  });
});
