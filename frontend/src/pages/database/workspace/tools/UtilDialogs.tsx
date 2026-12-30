import type { DaraGridHandle, DaraGridOptions } from '@daracl/grid-react';
import type { GenColumn, NamedItem } from '../apis/tools';
import { DaraGrid } from '@daracl/grid-react';
import { Copy, Download, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { TextField } from '@/common/components/form/fields';
import { WORKSPACE_GRID_BODY } from '@/common/components/grid/gridSearch';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Select } from '@/common/components/ui/select';
import { t } from '@/common/i18n';
import { copyText } from '@/common/utils/clipboard';
import { createUid } from '@/common/utils/uid';
import { saveBlob } from '@/http/download';
import { FormAlert } from '@/layouts/AuthLayout';
import {
  convertTableDdl,
  createTableDdl,
  fetchColumnSearchInfo,
  fetchDataTypes,
  fetchDdlConvertInfo,
  matchDataTypes,
  tableTemplateParam,
} from '../apis/tools';
import { loadObjectList } from '../objectMetaCache';
import { TablePicker, useTablePicker } from './ExportDialogs';

interface DialogProps {
  conuid: string;
  open: boolean;
  onClose: () => void;
}

/** 결과 SQL 보기 + 복사 / 편집기에 넣기 / 내려받기 */
function ScriptResult({ value, fileName, onInsert }: { value: string; fileName: string; onInsert?: (text: string) => void }) {
  if (!value) return null;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-end gap-1">
        <Button size="sm" variant="outline" onClick={() => void copyText(value).then(() => toast.success(t('복사했습니다.')))}>
          <Copy />
          {t('복사')}
        </Button>
        {onInsert && <Button size="sm" variant="outline" onClick={() => onInsert(value)}>{t('편집기에 넣기')}</Button>}
        <Button size="sm" variant="outline" onClick={() => saveBlob(new Blob([value], { type: 'text/plain;charset=utf-8' }), fileName)}>
          <Download />
          {t('내려받기')}
        </Button>
      </div>
      <pre aria-label={t('만든 SQL')} className="max-h-80 overflow-auto rounded border bg-muted p-3 text-xs whitespace-pre">{value}</pre>
    </div>
  );
}

function newColumn(index: number): GenColumn {
  return { name: `COLUMN_${index}`, typeName: 'VARCHAR', length: 255, nullable: 'Y', defaultVal: '', comment: '', primaryKey: false };
}

const GEN_ACTION = '$action';

/** 테이블 생성 컬럼 그리드(두 번 눌러 고치기, ☰ 로 순서 바꾸기) */
const GEN_FIELDS_BEFORE_TYPE = [
  { name: 'primaryKey', label: 'PK', width: 50, align: 'center' as const, renderer: { type: 'checkbox' }, editRenderer: { type: 'checkbox' } },
  { name: 'name', label: t('컬럼 이름'), width: 180 },
];
const GEN_FIELDS_AFTER_TYPE = [
  { name: 'length', label: t('길이'), width: 80, align: 'right' as const, editRenderer: { type: 'number' } },
  // 체크 = NULL 허용(PK 와 같은 체크박스)
  { name: 'nullable', label: 'NULL', width: 60, align: 'center' as const, renderer: { type: 'checkbox' }, editRenderer: { type: 'checkbox' } },
  { name: 'defaultVal', label: t('기본값'), width: 120 },
  { name: 'comment', label: t('설명'), width: 220 },
];

/** 그리드 행. NULL 허용은 체크박스라 참 / 거짓으로 둔다 */
type GenRow = Omit<GenColumn, 'nullable'> & { nullable: boolean; id: string; [GEN_ACTION]: string };

function genRow(column: GenColumn): GenRow {
  return { ...column, nullable: column.nullable === 'Y', id: createUid(), [GEN_ACTION]: t('빼기') };
}

/** 그리드 행 → 테이블 생성 컬럼. PK 는 NULL 을 허용하지 않는다 */
export function toGenColumns(rows: Record<string, unknown>[]): GenColumn[] {
  return rows.map((row) => {
    const primaryKey = row.primaryKey === true || row.primaryKey === 'true' || row.primaryKey === 'Y';
    const length = row.length === '' || row.length === null || row.length === undefined ? Number.NaN : Number(row.length);
    return {
      name: String(row.name ?? ''),
      typeName: String(row.typeName ?? '').trim().toUpperCase(),
      length: Number.isFinite(length) && length > 0 ? length : null,
      nullable: primaryKey || row.nullable === false || row.nullable === 'false' || row.nullable === 'N' ? 'N' : 'Y',
      defaultVal: String(row.defaultVal ?? ''),
      comment: String(row.comment ?? ''),
      primaryKey,
    };
  });
}

/** 테이블 생성 SQL 만들기(기존 utils/genTable.jsp). 컬럼은 그리드에서 두 번 눌러 고친다 */
export function GenTableDialog({ conuid, open, onClose, dbType, onInsert }: DialogProps & { dbType: string; onInsert: (text: string) => void }) {
  // DB 문법은 지금 연결한 DB 의 것으로 만든다(화면에서 고르지 않는다)
  const target = dbType.toUpperCase();
  const [tableName, setTableName] = useState('');
  const [tableComment, setTableComment] = useState('');
  // 처음 행. 그 뒤 추가 / 고치기 / 빼기 / 순서는 그리드가 들고 있다가 SQL 을 만들 때 읽는다
  const initialRows = useMemo(() => [genRow({ ...newColumn(1), name: 'ID', typeName: 'INTEGER', length: null, nullable: 'N', primaryKey: true })], []);
  const gridRef = useRef<DaraGridHandle>(null);
  const [count, setCount] = useState(initialRows.length);
  const [script, setScript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = () => (gridRef.current?.grid?.getAllItems() as Record<string, unknown>[] | undefined) ?? [];
  const removeRow = (id: string) => {
    gridRef.current?.grid?.removeItems([id]);
    setCount(rows().length);
  };
  const removeRef = useRef(removeRow);
  removeRef.current = removeRow;

  // 타입 자동 완성 : 고른 DB 문법의 타입 목록을 한 번 받아 두고(같은 DB 는 다시 받지 않는다) 입력할 때는 그 목록에서만 거른다
  const dataTypesRef = useRef<string[]>([]);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    dataTypesRef.current = [];
    fetchDataTypes(conuid, target).then((types) => {
      if (alive) dataTypesRef.current = types;
    }).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [conuid, target, open]);

  const fields = useMemo(() => [
    ...GEN_FIELDS_BEFORE_TYPE,
    {
      name: 'typeName',
      label: t('타입'),
      width: 150,
      editRenderer: {
        type: 'autocomplete',
        // 목록은 ref 로 읽는다(DB 문법을 바꿔도 그리드를 다시 만들지 않는다). 서버를 부르지 않으므로 기다리지 않는다
        listItem: { list: (info: { keyword?: string }, callback: (list: string[]) => void) => callback(matchDataTypes(dataTypesRef.current, info?.keyword ?? '')) },
        autocomplete: { minLength: 0, maxItems: 30, delay: 0, strict: false },
      },
    },
    ...GEN_FIELDS_AFTER_TYPE,
    { name: GEN_ACTION, label: '', width: 56, editable: false, renderer: { type: 'button', click: (info: { item?: GenRow }) => info?.item && removeRef.current(info.item.id) } },
  ], []);
  const options = useMemo(() => ({
    rowIdField: 'id',
    editable: true,
    body: { ...WORKSPACE_GRID_BODY, rowMove: { enabled: true, enabledDragHandle: true } },
  }) as unknown as DaraGridOptions, []);

  const addRow = () => {
    gridRef.current?.grid?.addItems([genRow(newColumn(rows().length + 1))]);
    setCount(rows().length);
  };

  const generate = async () => {
    if (!tableName.trim()) {
      setError(t('테이블 이름을 입력하세요.'));
      document.getElementById('gen-table-name')?.focus();
      return;
    }
    const columns = toGenColumns(rows());
    if (!columns.some((column) => column.name.trim())) {
      setError(t('컬럼을 하나 이상 입력하세요.'));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      setScript(await createTableDdl(conuid, '', target, tableTemplateParam(target, tableName, columns, tableComment)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} title={t('테이블 생성 SQL 만들기')} initialFocusId="gen-table-name" onClose={onClose} className="max-w-5xl" footer={<Button disabled={busy} onClick={() => void generate()}>{t('SQL 만들기')}</Button>}>
      <div className="flex flex-col gap-3">
        {error && <FormAlert type="error">{error}</FormAlert>}
        <div className="flex flex-wrap items-end gap-3">
          <TextField id="gen-table-name" label={t('테이블 이름')} required value={tableName} onChange={setTableName} className="w-56" />
          <TextField id="gen-table-comment" label={t('테이블 설명')} value={tableComment} onChange={setTableComment} className="w-64" />
        </div>
        <section aria-label={t('컬럼')} className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium">{t('컬럼')}</h3>
            <span className="text-xs text-muted-foreground">{t('{0}개 · 칸을 두 번 눌러 고치고, ☰ 를 끌어 순서를 바꿉니다.', count)}</span>
            <Button size="sm" variant="outline" className="ml-auto h-7" onClick={addRow}>
              <Plus />
              {t('컬럼 추가')}
            </Button>
          </div>
          <DaraGrid ref={gridRef} items={initialRows} fields={fields} height={260} options={options} />
        </section>
        <ScriptResult value={script} fileName={`${tableName || 'table'}.sql`} onInsert={onInsert} />
      </div>
    </Dialog>
  );
}

/** 테이블 DDL 을 다른 DB 문법으로(기존 utils/tableDDLConvert.jsp) */
export function DdlConvertDialog({ conuid, open, onClose, onInsert }: DialogProps & { onInsert: (text: string) => void }) {
  const [dbTypes, setDbTypes] = useState<string[]>([]);
  const [target, setTarget] = useState('');
  const [script, setScript] = useState('');
  const [busy, setBusy] = useState(false);
  const picker = useTablePicker(conuid, open, async () => {
    const info = await fetchDdlConvertInfo(conuid);
    setDbTypes(info.dbTypeList ?? []);
    setTarget((prev) => prev || info.dbTypeList?.[0] || '');
    return info;
  });

  const convert = async () => {
    if (picker.selected.length === 0) {
      picker.setError(t('변환할 테이블을 추가하세요.'));
      return;
    }
    setBusy(true);
    try {
      setScript((await convertTableDdl(conuid, picker.schema, target, picker.selected)).join('\n\n'));
    } catch (e) {
      picker.setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} title={t('테이블 DDL 변환')} onClose={onClose} className="max-w-4xl" footer={<Button disabled={busy || !target} onClick={() => void convert()}>{t('변환')}</Button>}>
      <div className="flex flex-col gap-3">
        {picker.error && <FormAlert type="error">{picker.error}</FormAlert>}
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex items-center gap-2 text-sm">
            <span className="font-medium">{t('스키마')}</span>
            <Select value={picker.schema} onChange={(e) => picker.setSchema(e.target.value)} className="w-48">
              {picker.schemas.map((name) => <option key={name} value={name}>{name}</option>)}
            </Select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <span className="font-medium">{t('바꿀 DB 문법')}</span>
            <Select value={target} onChange={(e) => setTarget(e.target.value)} className="w-40">
              {dbTypes.map((type) => <option key={type} value={type}>{type}</option>)}
            </Select>
          </label>
        </div>
        <TablePicker picker={picker} label={t('변환할 테이블')} />
        <ScriptResult value={script} fileName={`ddl-${target.toLowerCase()}.sql`} onInsert={onInsert} />
      </div>
    </Dialog>
  );
}

interface ColumnHit {
  id: string;
  table: string;
  column: string;
  typeAndLength: string;
  nullable: string;
  comment: string;
}

/** 'a*b' 같은 와일드카드 검색어를 정규식으로 */
export function columnMatcher(keyword: string): (value: string) => boolean {
  const text = keyword.trim().toLowerCase();
  if (!text) return () => true;
  if (!text.includes('*') && !text.includes('?')) return (value) => value.toLowerCase().includes(text);
  const pattern = new RegExp(`^${text.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
  return (value) => pattern.test(value);
}

/** 찾은 컬럼 그리드 */
const HIT_FIELDS: { name: Exclude<keyof ColumnHit, 'id'>; label: string; width: number; align?: 'center' }[] = [
  { name: 'table', label: t('테이블'), width: 200 },
  { name: 'column', label: t('컬럼'), width: 180 },
  { name: 'typeAndLength', label: t('타입'), width: 130 },
  { name: 'nullable', label: 'NULL', width: 60, align: 'center' },
  { name: 'comment', label: t('설명'), width: 220 },
];

/** toolbar 값(dropdown 은 배열로 온다) → 글자 */
function toolbarText(value: unknown): string {
  return String((Array.isArray(value) ? value[0] : value) ?? '').trim();
}

/**
 * 테이블 컬럼 찾기(기존 utils/tableColumnSearch.jsp).
 * 스키마 고르기 · 컬럼 찾기 · 파일 받기(CSV, Excel)는 모두 grid 의 toolbar 에 둔다.
 */
export function ColumnSearchDialog({ conuid, open, onClose }: DialogProps) {
  // schemas 를 읽으면 toolbar 를 한 번 만든다. first 는 처음 보여 줄 스키마
  const [schemaInfo, setSchemaInfo] = useState<{ list: string[]; first: string } | null>(null);
  const [schema, setSchema] = useState('');
  const [tables, setTables] = useState<NamedItem[]>([]);
  const [applied, setApplied] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const gridRef = useRef<DaraGridHandle>(null);

  useEffect(() => {
    if (!open) return;
    setApplied('');
    fetchColumnSearchInfo(conuid)
      .then((info) => {
        const list = info.schemaList ?? [];
        const first = info.currentSchemaName || list[0] || '';
        setSchemaInfo({ list, first });
        setSchema(first);
      })
      .catch((e: Error) => setError(e.message));
  }, [conuid, open]);

  useEffect(() => {
    if (!open || !schema) return;
    setLoading(true);
    // 객체 목록을 읽어 둔 것이 있으면 그것을 쓴다(objectMetaCache)
    loadObjectList(conuid, 'table', schema)
      .then(setTables)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [conuid, open, schema]);

  const hits = useMemo<ColumnHit[]>(() => {
    const match = columnMatcher(applied);
    return tables.flatMap((table) => ((table.colList ?? []) as { name: string; typeAndLength?: string; nullable?: string; comment?: string }[])
      .map((column) => ({ id: `${table.name}.${column.name}`, table: table.name, column: column.name, typeAndLength: column.typeAndLength ?? '', nullable: column.nullable ?? '', comment: column.comment ?? '' }))
      // 보이는 모든 열(테이블 · 컬럼 · 타입 · NULL · 설명)에서 찾는다
      .filter((hit) => !applied || HIT_FIELDS.some((field) => match(hit[field.name]))));
  }, [tables, applied]);

  // toolbar 는 스키마 목록을 읽은 뒤 한 번만 만든다(고른 값 · 찾는 말이 지워지지 않게)
  const options = useMemo<DaraGridOptions>(() => ({
    body: WORKSPACE_GRID_BODY,
    rowIdField: 'id',
    aside: { lineNumber: { enabled: true, width: 44 } },
    toolbar: {
      enabled: true,
      height: 38,
      items: [[
        {
          position: 'left',
          children: [
            {
              name: 'schema',
              label: t('스키마'),
              width: 170,
              defaultValue: schemaInfo?.first ?? '',
              renderer: { type: 'dropdown', listItem: { list: (schemaInfo?.list ?? []).map((name) => ({ label: name, value: name })) } },
              change: ({ value }: { value: unknown }) => {
                const next = toolbarText(value);
                if (next) setSchema(next);
              },
            },
            {
              name: 'searchValue',
              renderer: 'search',
              placeholder: t('모든 열에서 찾기 (* ? 사용 가능)'),
              width: 260,
              // 서버에 묻지 않고 읽어 둔 테이블 정보에서 찾는다
              search: () => {
                setApplied(toolbarText(gridRef.current?.grid?.getToolbarValues()?.searchValue));
                return false;
              },
            },
          ],
        },
        {
          position: 'right',
          children: [
            {
              name: 'fileFormat',
              width: 200,
              defaultValue: 'csv',
              renderer: {
                type: 'exportFile',
                downloadLabel: t('다운로드'),
                listItem: { list: [{ label: 'CSV', value: 'csv' }, { label: 'Excel', value: 'excel' }] },
                exportOptions: { csv: { fileName: 'column-search.csv' }, excel: { fileName: 'column-search.xlsx', sheetName: 'columns' } },
              },
            },
          ],
        },
      ]],
    },
  } as unknown as DaraGridOptions), [schemaInfo]);

  return (
    <Dialog open={open} title={t('테이블 컬럼 찾기')} onClose={onClose} className="max-w-5xl">
      <div className="flex flex-col gap-3">
        {error && <FormAlert type="error">{error}</FormAlert>}
        <p className="text-xs text-muted-foreground" aria-live="polite">{loading ? t('테이블 정보를 불러오는 중…') : t('테이블 {0}개 · 찾은 컬럼 {1}개', tables.length, hits.length)}</p>
        <section aria-label={t('찾은 컬럼')}>
          {schemaInfo && <DaraGrid ref={gridRef} items={hits} fields={HIT_FIELDS} height={440} options={options} />}
        </section>
      </div>
    </Dialog>
  );
}
