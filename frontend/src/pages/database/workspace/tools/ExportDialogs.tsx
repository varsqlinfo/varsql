import type { DaraGridHandle, DaraGridOptions } from '@daracl/grid-react';
import type { DataExportType, NamedItem, SpecColumn } from '../apis/tools';
import { DaraGrid } from '@daracl/grid-react';
import { Download } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { NumberField, TextField } from '@/common/components/form/fields';
import { GRID_SEARCH, WORKSPACE_GRID_BODY } from '@/common/components/grid/gridSearch';
import { TransferList } from '@/common/components/TransferList';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Select } from '@/common/components/ui/select';
import { t } from '@/common/i18n';
import { createUid } from '@/common/utils/uid';
import { downloadUrl } from '@/http/download';
import { FormAlert } from '@/layouts/AuthLayout';
import { fileDownloadUrl } from '@/pages/user/preferences/apis';
import {
  downloadDdl,
  downloadSpec,
  exportTableDataResult,
  fetchDdlExportInfo,
  fetchDdlObjects,
  fetchExportTables,
  fetchSpecInfo,
  fetchTableDataInfo,
  parseSetting,
} from '../apis/tools';

interface DialogProps {
  conuid: string;
  open: boolean;
  onClose: () => void;
}

/** 스키마 고르기 + 테이블 고르기(명세서 / 테이블 데이터 / DDL 변환이 같이 쓴다) */
export function useTablePicker(conuid: string, open: boolean, load: () => Promise<{ currentSchemaName: string; schemaList?: string[] }>) {
  const [schemas, setSchemas] = useState<string[]>([]);
  const [schema, setSchema] = useState('');
  const [tables, setTables] = useState<NamedItem[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    load()
      .then((info) => {
        setSchemas(info.schemaList ?? []);
        setSchema(info.currentSchemaName || info.schemaList?.[0] || '');
      })
      .catch((e: Error) => setError(e.message));
    // load 는 화면마다 고정된 함수
  }, [conuid, open]);

  useEffect(() => {
    if (!open || !schema) return;
    setSelected([]);
    fetchExportTables(conuid, schema).then(setTables).catch((e: Error) => setError(e.message));
  }, [conuid, open, schema]);

  return { schemas, schema, setSchema, tables, selected, setSelected, error, setError };
}

function SchemaSelect({ schemas, value, onChange }: { schemas: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="font-medium">{t('스키마')}</span>
      <Select value={value} onChange={(e) => onChange(e.target.value)} className="w-56" disabled={schemas.length === 0}>
        {schemas.length === 0 && <option value="">-</option>}
        {schemas.map((name) => <option key={name} value={name}>{name}</option>)}
      </Select>
    </label>
  );
}

/** 테이블 그리드 컬럼(이름 / 설명) */
const TABLE_COLUMNS = [
  { name: 'label', label: t('테이블'), width: 150 },
  { name: 'remarks', label: t('설명'), width: 90 },
];

/** 테이블 고르기(그리드): 행마다 [추가] / [삭제], 대상은 ⋮⋮ 로 순서 바꾸기, 그리드 검색 */
export function TablePicker({ picker, label = t('대상 테이블') }: { picker: ReturnType<typeof useTablePicker>; label?: string }) {
  const { tables, selected, setSelected } = picker;
  const toItem = (name: string) => ({ id: name, label: name, remarks: tables.find((table) => table.name === name)?.remarks ?? '' });
  return (
    <TransferList
      sourceLabel={t('테이블')}
      targetLabel={label}
      columns={TABLE_COLUMNS}
      source={tables.map((table) => toItem(table.name))}
      target={selected.map(toItem)}
      onAdd={(ids) => setSelected([...selected, ...ids])}
      onRemove={(ids) => setSelected(selected.filter((name) => !ids.includes(name)))}
      onReorder={setSelected}
    />
  );
}

/** 명세서 컬럼 그리드(하나): 체크한 컬럼만 넣고, 이름 / 너비를 고치고(기존 specMain 의 컬럼 상세), ☰ 로 순서를 바꾼다 */
const SPEC_FIELDS = [
  { name: 'code', label: t('컬럼'), width: 160, editable: false },
  { name: 'title', label: t('이름(두 번 눌러 고치기)'), width: 220 },
  { name: 'width', label: t('너비'), width: 80, align: 'right' as const, editRenderer: { type: 'number' } },
];
const SPEC_GRID_OPTIONS = {
  rowIdField: 'code',
  editable: true,
  search: GRID_SEARCH,
  aside: { rowCheckbox: { enabled: true, width: 30 } },
  body: { ...WORKSPACE_GRID_BODY, rowMove: { enabled: true, enabledDragHandle: true } },
} as unknown as DaraGridOptions;

type SpecRow = SpecColumn & { checked: boolean };

/** 저장한 컬럼(체크, 순서대로) 뒤에 나머지 기본 컬럼(체크 안 함)을 붙인다 */
export function specRows(all: SpecColumn[], saved: SpecColumn[]): SpecRow[] {
  const savedCodes = new Set(saved.map((column) => column.code));
  return [
    ...saved.map((column) => ({ code: column.code, title: column.title, width: specWidth(column), checked: true })),
    ...all.filter((column) => !savedCodes.has(column.code)).map((column) => ({ code: column.code, title: column.title, width: specWidth(column), checked: saved.length === 0 })),
  ];
}

/** 그리드 행 → 서버로 보낼 명세서 컬럼(체크한 것만, 그리드 순서대로) */
export function checkedSpecColumns(rows: Record<string, unknown>[], checkedCodes: string[]): SpecColumn[] {
  const checked = new Set(checkedCodes.map(String));
  return rows
    .filter((row) => checked.has(String(row.code)))
    .map((row) => {
      const width = Number(row.width);
      return { code: String(row.code), title: String(row.title ?? '').trim() || String(row.code), ...(width > 0 ? { width } : {}) };
    });
}

/** 명세서 컬럼 너비(사용자 값 → 기본값) */
function specWidth(column: SpecColumn): number | undefined {
  return column.width ?? column.custom?.width;
}

/** 테이블 명세서 내보내기(기존 tools/export/specMain.jsp) */
export function SpecExportDialog({ conuid, open, onClose }: DialogProps) {
  // 명세서 컬럼 그리드(처음 값). 순서 / 고친 값 / 체크는 그리드가 들고 있다가 내려받을 때 읽는다
  const [rows, setRows] = useState<SpecRow[]>([]);
  const specGridRef = useRef<DaraGridHandle>(null);
  const [exportName, setExportName] = useState('table_spec');
  const [sheetFlag, setSheetFlag] = useState(false);
  const [definition, setDefinition] = useState(true);
  const [busy, setBusy] = useState(false);
  const picker = useTablePicker(conuid, open, async () => {
    const info = await fetchSpecInfo(conuid);
    const setting = parseSetting(info.userSettingInfo, { exportName: 'table_spec', sheetFlag: 'false', addTableDefinitionFlag: true, columns: [] as SpecColumn[] });
    // 저장해 둔 설정(이름 / 너비 / 순서)이 있으면 그대로, 없으면 기본 컬럼 전체
    const saved = Array.isArray(setting.columns) ? setting.columns.filter((column) => column && column.code) : [];
    setRows(specRows(info.columnInfo ?? [], saved));
    setExportName(setting.exportName || 'table_spec');
    setSheetFlag(String(setting.sheetFlag) === 'true');
    setDefinition(setting.addTableDefinitionFlag !== false);
    return info;
  });

  const specItems = useMemo(() => rows.map(({ checked: _checked, ...row }) => ({ ...row, width: row.width ?? '' })), [rows]);
  // 그리드를 그린 뒤 처음 체크 상태를 넣는다
  useEffect(() => {
    if (rows.length === 0) return undefined;
    const timer = window.setTimeout(() => {
      const grid = specGridRef.current?.grid;
      if (!grid) return;
      grid.setAllCheckedItems(false);
      const codes = rows.filter((row) => row.checked).map((row) => row.code);
      if (codes.length > 0) grid.setCheckedItemByValue('code', codes);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [rows]);

  const run = async () => {
    if (picker.selected.length === 0) {
      picker.setError(t('내보낼 테이블을 추가하세요.'));
      return;
    }
    const grid = specGridRef.current?.grid;
    const chosen = grid ? checkedSpecColumns(grid.getAllItems(), grid.getCheckedItemByName('code')) : [];
    if (chosen.length === 0) {
      picker.setError(t('명세서 컬럼을 하나 이상 체크하세요.'));
      return;
    }
    setBusy(true);
    try {
      const name = await downloadSpec(conuid, {
        exportName: exportName.trim() || 'table_spec',
        schema: picker.schema,
        sheetFlag: sheetFlag ? 'true' : 'false',
        addTableDefinitionFlag: definition,
        tables: picker.selected.map((table) => ({ name: table })),
        columns: chosen,
      });
      toast.success(t('{0} 을 내려받았습니다.', name));
    } catch (e) {
      picker.setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={t('테이블 명세서 내보내기')}
      onClose={onClose}
      className="max-w-4xl"
      footer={(
        <Button disabled={busy} onClick={() => void run()}>
          <Download />
          {busy ? t('만드는 중…') : t('내려받기')}
        </Button>
      )}
    >
      <div className="flex flex-col gap-3">
        {picker.error && <FormAlert type="error">{picker.error}</FormAlert>}
        <div className="flex flex-wrap items-end gap-3">
          <SchemaSelect schemas={picker.schemas} value={picker.schema} onChange={picker.setSchema} />
          <TextField id="spec-name" label={t('파일 이름')} value={exportName} onChange={setExportName} className="w-56" />
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={sheetFlag} onChange={(e) => setSheetFlag(e.target.checked)} />
            {t('테이블마다 시트 나누기')}
          </label>
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={definition} onChange={(e) => setDefinition(e.target.checked)} />
            {t('테이블 정의 시트 넣기')}
          </label>
        </div>
        <TablePicker picker={picker} />
        <section aria-label={t('명세서 컬럼')} className="flex flex-col gap-1">
          <h3 className="text-sm font-medium">{t('명세서 컬럼')}</h3>
          <div data-testid="spec-columns">
            <DaraGrid ref={specGridRef} items={specItems} fields={SPEC_FIELDS} height={240} options={SPEC_GRID_OPTIONS} />
          </div>
          <p className="text-xs text-muted-foreground">{t('체크한 컬럼만 명세서에 넣습니다. ☰ 를 끌어 순서를 바꾸고, 이름 / 너비 칸은 두 번 눌러 고칩니다.')}</p>
        </section>
      </div>
    </Dialog>
  );
}

/** DDL 객체 그리드: 앞 체크박스로 내보낼 객체를 고른다 */
const DDL_FIELDS = [
  { name: 'name', label: t('객체명'), width: 260 },
  { name: 'remarks', label: t('설명'), width: 300 },
];
const DDL_GRID_OPTIONS = {
  body: WORKSPACE_GRID_BODY,
  rowIdField: 'name',
  search: GRID_SEARCH,
  aside: { rowCheckbox: { enabled: true, width: 30 } },
} as unknown as DaraGridOptions;

/** 그리드 목록 순서대로 체크한 이름 */
export function checkedNames(items: { name: string }[], checked: unknown[]): string[] {
  const set = new Set(checked.map(String));
  return items.map((item) => item.name).filter((name) => set.has(name));
}

/** DDL 내보내기(기존 tools/export/ddlMain.jsp): 객체 유형 탭마다 체크박스 그리드에서 고른다 */
export function DdlExportDialog({ conuid, open, onClose }: DialogProps) {
  const [schemas, setSchemas] = useState<string[]>([]);
  const [schema, setSchema] = useState('');
  const [types, setTypes] = useState<{ name: string; contentid: string }[]>([]);
  const [type, setType] = useState('table');
  const [objects, setObjects] = useState<Record<string, NamedItem[]>>({});
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [exportName, setExportName] = useState('ddl_export');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    fetchDdlExportInfo(conuid)
      .then((info) => {
        setSchemas(info.schemaList ?? []);
        setSchema(info.currentSchemaName || info.schemaList?.[0] || '');
        setTypes(info.exportServiceMenu ?? []);
        setType(info.exportServiceMenu?.[0]?.contentid ?? 'table');
      })
      .catch((e: Error) => setError(e.message));
  }, [conuid, open]);

  useEffect(() => {
    if (!open || !schema || types.length === 0) return;
    setSelected({});
    fetchDdlObjects(conuid, schema, types.map((item) => item.contentid)).then(setObjects).catch((e: Error) => setError(e.message));
  }, [conuid, open, schema, types]);

  const total = Object.values(selected).reduce((sum, list) => sum + list.length, 0);
  const ddlGridRef = useRef<DaraGridHandle>(null);
  const items = useMemo(() => (objects[type] ?? []).map((item) => ({ name: item.name, remarks: item.remarks ?? '' })), [objects, type]);
  // 유형을 바꾸면 그 유형의 체크를 그리드에 다시 넣는다(selected 는 넣을 때만 읽는다)
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const grid = ddlGridRef.current?.grid;
      if (!grid) return;
      grid.setAllCheckedItems(false);
      const names = selectedRef.current[type] ?? [];
      if (names.length > 0) grid.setCheckedItemByValue('name', names);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [items, type]);
  /** 그리드의 체크 상태를 현재 유형의 선택으로 올린다(체크 / 전체 체크 클릭 뒤) */
  const syncChecked = () => {
    const grid = ddlGridRef.current?.grid;
    if (!grid) return;
    const names = checkedNames(items, grid.getCheckedItemByName('name'));
    setSelected((prev) => ((prev[type] ?? []).join('\u0000') === names.join('\u0000') ? prev : { ...prev, [type]: names }));
  };

  const run = async () => {
    if (total === 0) {
      setError(t('내보낼 객체를 추가하세요.'));
      return;
    }
    setBusy(true);
    try {
      const exportInfo = Object.fromEntries(Object.entries(selected).filter(([, list]) => list.length > 0).map(([key, list]) => [key, list.map((name) => ({ name }))]));
      const name = await downloadDdl(conuid, schema, exportName.trim() || 'ddl_export', exportInfo);
      toast.success(t('{0} 을 내려받았습니다.', name));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={t('DDL 내보내기')}
      onClose={onClose}
      className="max-w-4xl"
      footer={(
        <Button disabled={busy} onClick={() => void run()}>
          <Download />
          {busy ? t('만드는 중…') : t('내려받기({0})', total)}
        </Button>
      )}
    >
      <div className="flex flex-col gap-3">
        {error && <FormAlert type="error">{error}</FormAlert>}
        <div className="flex flex-wrap items-end gap-3">
          <SchemaSelect schemas={schemas} value={schema} onChange={setSchema} />
          <TextField id="ddl-name" label={t('파일 이름')} value={exportName} onChange={setExportName} className="w-56" />
        </div>
        <div role="tablist" aria-label={t('객체 유형')} className="flex flex-wrap gap-1 border-b">
          {types.map((item) => (
            <Button key={item.contentid} role="tab" aria-selected={type === item.contentid} size="sm" variant="ghost" className={type === item.contentid ? 'border-b-2 border-primary' : ''} onClick={() => setType(item.contentid)}>
              {`${item.name}${selected[item.contentid]?.length ? ` (${selected[item.contentid].length})` : ''}`}
            </Button>
          ))}
        </div>
        <section aria-label={t('DDL 객체')} className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium">{t('{0} 목록', types.find((item) => item.contentid === type)?.name ?? '')}</h3>
            <span className="text-xs text-muted-foreground">{t('{0} / {1}개 체크', (selected[type] ?? []).length, items.length)}</span>
          </div>
          {/* 체크 / 전체 체크를 누른 뒤 그리드의 체크 상태를 읽는다 */}
          <div data-testid="ddl-objects" onClickCapture={() => window.setTimeout(syncChecked, 0)} onKeyUpCapture={() => window.setTimeout(syncChecked, 0)}>
            <DaraGrid ref={ddlGridRef} items={items} fields={DDL_FIELDS} height={300} options={DDL_GRID_OPTIONS} />
          </div>
          <p className="text-xs text-muted-foreground">{t('체크한 객체만 내보냅니다. 유형 탭마다 따로 체크하며, 머리글 체크박스로 전체를 체크합니다.')}</p>
        </section>
      </div>
    </Dialog>
  );
}

const DATA_TYPES: { value: DataExportType; label: string }[] = [
  { value: 'json', label: 'JSON' },
  { value: 'xml', label: 'XML' },
  { value: 'csv', label: 'CSV' },
  { value: 'sql', label: 'INSERT SQL' },
];

/** 테이블 데이터 내보내기(기존 tools/export/tableDataExport.jsp). 서버가 zip 을 만들어 내 파일에 넣는다 */
export function TableDataExportDialog({ conuid, open, onClose, maxExportCount }: DialogProps & { maxExportCount: number }) {
  const [exportType, setExportType] = useState<DataExportType>('json');
  const [fileName, setFileName] = useState('table-data-export');
  const [limit, setLimit] = useState(maxExportCount > 0 ? maxExportCount : 1000);
  const [charset, setCharset] = useState('utf-8');
  const [conditions, setConditions] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [fileId, setFileId] = useState<string | null>(null);
  const picker = useTablePicker(conuid, open, async () => {
    const info = await fetchTableDataInfo(conuid);
    const setting = parseSetting(info.userSettingInfo, { exportName: '', fileName: '' });
    setFileName(setting.fileName || setting.exportName || 'table-data-export');
    return info;
  });
  const limitError = limit < 1 || (maxExportCount > 0 && limit > maxExportCount) ? t('1 ~ {0} 사이로 입력하세요.', maxExportCount > 0 ? maxExportCount : '∞') : undefined;
  const items = useMemo(() => picker.selected.map((name) => ({ name, condition: conditions[name]?.trim() || undefined })), [picker.selected, conditions]);

  const run = async () => {
    if (items.length === 0) {
      picker.setError(t('내보낼 테이블을 추가하세요.'));
      return;
    }
    if (limitError) return;
    setBusy(true);
    setFileId(null);
    try {
      const { fileId: id, failedTables } = await exportTableDataResult(conuid, { schema: picker.schema, exportType, fileName: fileName.trim() || 'table-data-export', limit, charset: charset.trim() || 'utf-8', exportItems: items }, createUid());
      setFileId(id);
      if (id) downloadUrl(fileDownloadUrl(id));
      if (failedTables.length > 0) toast.warning(t('내보내지 못한 테이블이 있습니다: {0}', failedTables.join(', ')));
      else toast.success(t('내보냈습니다. 환경설정 > 내보낸 파일에서도 받을 수 있습니다.'));
    } catch (e) {
      picker.setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      title={t('테이블 데이터 내보내기')}
      onClose={onClose}
      className="max-w-4xl"
      footer={(
        <Button disabled={busy} onClick={() => void run()}>
          <Download />
          {busy ? t('내보내는 중…') : t('내보내기')}
        </Button>
      )}
    >
      <div className="flex flex-col gap-3">
        {picker.error && <FormAlert type="error">{picker.error}</FormAlert>}
        {fileId && <FormAlert type="success"><a className="underline" href={fileDownloadUrl(fileId)} download>{t('만든 파일 다시 받기')}</a></FormAlert>}
        <div className="flex flex-wrap items-end gap-3">
          <SchemaSelect schemas={picker.schemas} value={picker.schema} onChange={picker.setSchema} />
          <TextField id="data-name" label={t('파일 이름')} value={fileName} onChange={setFileName} className="w-48" />
          <NumberField id="data-limit" label={t('테이블당 최대 행')} value={limit} onChange={setLimit} error={limitError} min={1} max={maxExportCount > 0 ? maxExportCount : undefined} className="w-36" />
          <TextField id="data-charset" label={t('문자셋')} value={charset} onChange={setCharset} className="w-28" />
        </div>
        <div role="radiogroup" aria-label={t('파일 형식')} className="flex gap-4 text-sm">
          {DATA_TYPES.map((type) => (
            <label key={type.value} className="flex items-center gap-1.5">
              <input type="radio" name="dataExportType" checked={exportType === type.value} onChange={() => setExportType(type.value)} />
              {type.label}
            </label>
          ))}
        </div>
        <TablePicker picker={picker} />
        {picker.selected.length > 0 && (
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1 text-sm font-medium">{t('조건(WHERE 뒤에 붙일 식, 비우면 전체)')}</legend>
            {picker.selected.map((name) => (
              <label key={name} className="flex items-center gap-2 text-xs">
                <span className="w-40 shrink-0 truncate font-mono">{name}</span>
                <input className="h-7 flex-1 rounded border bg-background px-2 font-mono" aria-label={t('{0} 조건', name)} value={conditions[name] ?? ''} onChange={(e) => setConditions({ ...conditions, [name]: e.target.value })} />
              </label>
            ))}
          </fieldset>
        )}
      </div>
    </Dialog>
  );
}
