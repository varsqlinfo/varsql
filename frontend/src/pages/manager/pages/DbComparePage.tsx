import type { DaraGridHandle, DaraGridOptions, GridFieldOption } from '@daracl/grid-react';
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject } from 'react';
import type { ManagedDatabase, ObjectTypeInfo } from '../apis';
import type { CompareColumnKey, CompareColumnRow, ObjectMeta } from '../dbCompare';
import type { ReportFormat } from './DbCompareResult';
import { DaraGrid } from '@daracl/grid-react';
import { GitCompare, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { LazyDiffViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { LoadingView } from '@/common/components/StatusView';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { Select } from '@/common/components/ui/select';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { FormAlert } from '@/layouts/AuthLayout';
import { fetchObjectMetadata, fetchObjectTypes } from '../apis';
import { DatabaseSelect, useDatabaseOptions } from '../components';
import { alignColumns, compareObjectList, defaultSchema, searchObjects } from '../dbCompare';
import { buildReport, reportFileName, reportHtml, reportXlsx } from '../dbCompareReport';
import { DbCompareResult } from './DbCompareResult';

/** DB 한쪽(DB + 스키마) 고르기 */
function useSide(databases: ManagedDatabase[]) {
  const [vconnid, setVconnid] = useState('');
  const [schema, setSchema] = useState('');
  const [schemas, setSchemas] = useState<string[]>([]);
  const [types, setTypes] = useState<ObjectTypeInfo[]>([]);
  const dbSchema = databases.find((db) => db.vconnid === vconnid)?.vdbschema;
  useEffect(() => {
    setSchemas([]);
    setSchema('');
    setTypes([]);
    if (!vconnid) return;
    fetchObjectTypes('diff', vconnid)
      .then((result) => {
        setTypes(result.list);
        setSchemas(result.schemas);
        // 기존 sourceChange: DB 의 기본 스키마가 목록에 있으면 그것, 아니면 첫 번째
        setSchema(defaultSchema(result.schemas, dbSchema));
      })
      .catch((e: Error) => toast.error(e.message));
    // dbSchema 는 vconnid 가 정해지면 같이 정해진다
  }, [vconnid]);
  return { vconnid, setVconnid, schema, setSchema, schemas, types };
}

type GridRow = Record<string, unknown>;

/** 코어 그리드의 스크롤 이동(공개 API 가 없어 내부 스크롤 객체를 쓴다. 없으면 아무것도 하지 않는다) */
interface CoreScroll {
  verticalScroll?: { moveVerticalScrollPosition?: (top: number, draw?: boolean, update?: boolean) => void };
  horizontalScroll?: { moveHorizontalScrollPosition?: (left: number, draw?: boolean, update?: boolean) => void };
}

function coreScroll(handle: DaraGridHandle | null): CoreScroll | undefined {
  const main = (handle?.grid as unknown as { gridMain?: { getScroll?: () => CoreScroll } } | null)?.gridMain;
  return main?.getScroll?.();
}

/** 다른 그리드 스크롤을 같은 위치로(기존 moveVScrollPosition(top,'',false): 그쪽 onUpdate 는 부르지 않는다) */
function followScroll(other: RefObject<DaraGridHandle | null>, axis: 'v' | 'h', position: number) {
  const scroll = coreScroll(other.current);
  if (axis === 'v') scroll?.verticalScroll?.moveVerticalScrollPosition?.(position, true, false);
  else scroll?.horizontalScroll?.moveHorizontalScrollPosition?.(position, true, false);
}

function scrollOptions(other: RefObject<DaraGridHandle | null>, enabled: () => boolean): DaraGridOptions['scroll'] {
  return {
    vertical: {
      onUpdate: (info: { scrollTop: number }) => {
        if (enabled()) followScroll(other, 'v', info.scrollTop);
        return true;
      },
    },
    horizontal: {
      onUpdate: (info: { scrollLeft: number }) => {
        if (enabled()) followScroll(other, 'h', info.scrollLeft);
        return true;
      },
    },
  } as DaraGridOptions['scroll'];
}

const LINE_NUMBER = { lineNumber: { enabled: true, width: 34 } };

/** 원천 / 대상 객체 목록 그리드 */
function ObjectGrid({ gridRef, other, label, count, items, objectType, sync, onPick }: {
  gridRef: RefObject<DaraGridHandle | null>;
  other: RefObject<DaraGridHandle | null>;
  label: string;
  count: string;
  items: ObjectMeta[];
  objectType: string;
  sync: RefObject<boolean>;
  onPick: (item: ObjectMeta) => void;
}) {
  const pick = useRef(onPick);
  pick.current = onPick;
  const fields = useMemo<GridFieldOption[]>(() => [
    { name: 'name', label: objectType === 'table' ? 'Table' : 'Object Name', width: 160 },
    { name: 'remarks', label: t('설명'), width: 120 },
  ], [objectType]);
  const options = useMemo<DaraGridOptions>(() => ({
    rowIdField: 'name',
    selectionMode: 'row',
    aside: LINE_NUMBER,
    scroll: scrollOptions(other, () => sync.current === true),
    body: {
      cellClick: (info: { item?: GridRow }) => {
        if (info?.item) pick.current(info.item as unknown as ObjectMeta);
      },
    },
  }) as DaraGridOptions, [other, sync]);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <p className="truncate text-xs font-medium" title={label}>
        {label}
        {' '}
        <span className="text-muted-foreground">{count}</span>
      </p>
      <div aria-label={t('{0} 객체 목록', label)}>
        <DaraGrid ref={gridRef} items={items as unknown as GridRow[]} fields={fields} height={240} options={options} />
      </div>
    </div>
  );
}

const COLUMN_LABELS: { key: CompareColumnKey; label: string; width: number; align?: 'center' }[] = [
  { key: 'name', label: t('컬럼명'), width: 120 },
  { key: 'typeAndLength', label: t('데이터타입'), width: 110 },
  { key: 'constraints', label: 'Key', width: 50, align: 'center' },
  { key: 'defaultVal', label: t('기본값'), width: 70 },
  { key: 'nullable', label: t('널여부'), width: 55 },
  { key: 'comment', label: t('설명'), width: 90 },
];

/** 짝이 없거나 값이 다른 칸은 강조(기존 errorFormatter / styleClass) */
const COLUMN_FIELDS: GridFieldOption[] = COLUMN_LABELS.map(({ key, label, width, align }) => ({
  name: key,
  label,
  width,
  align,
  // grid 색 class: 다른 값 / 없는 컬럼은 노랑(dg-warning), 한쪽에만 있는 컬럼은 빨강(dg-danger)
  cellClassName: (info: { item?: CompareColumnRow }) => {
    const item = info?.item;
    if (!item) return '';
    if (item._missing || item._ne.includes(key)) return 'dg-warning';
    return item._extra ? 'dg-danger' : '';
  },
}));

function displayRows(rows: CompareColumnRow[]): GridRow[] {
  return rows.map((row) => (row._missing ? { ...row, ...Object.fromEntries(COLUMN_LABELS.map(({ key }) => [key, '-----'])) } : row) as unknown as GridRow);
}

/** 컬럼 비교 그리드 한 쪽 */
function ColumnGrid({ gridRef, other, label, remarks, remarksDiff, rows }: {
  gridRef: RefObject<DaraGridHandle | null>;
  other: RefObject<DaraGridHandle | null>;
  label: string;
  remarks: string;
  remarksDiff: boolean;
  rows: CompareColumnRow[];
}) {
  const options = useMemo<DaraGridOptions>(() => ({
    rowIdField: '_rowKey',
    aside: LINE_NUMBER,
    scroll: scrollOptions(other, () => true),
    message: { empty: t('테이블이 존재 하지 않습니다') },
  }) as DaraGridOptions, [other]);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <p className="truncate text-xs" title={remarks}>
        <span className="font-medium">{label}</span>
        {' '}
        <span className={cn(remarksDiff && 'font-semibold text-destructive')}>{remarks}</span>
      </p>
      <div aria-label={t('{0} 컬럼', label)}>
        <DaraGrid ref={gridRef} items={displayRows(rows)} fields={COLUMN_FIELDS} height={600} options={options} />
      </div>
    </div>
  );
}

interface CompareData {
  objectType: string;
  objectTypeName: string;
  /** 비교한 때(보고서 일시) */
  createdAt: Date;
  source: ObjectMeta[];
  target: ObjectMeta[];
  sourceLabel: string;
  targetLabel: string;
  sourceSchema: string;
  targetSchema: string;
}

interface Detail {
  source?: ObjectMeta;
  target?: ObjectMeta;
}

function toMeta(item: Record<string, unknown>): ObjectMeta {
  return { ...item, name: String(item.name ?? '') } as ObjectMeta;
}

/** 파일 내려받기 */
function saveFile(data: BlobPart, type: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // 내려받기가 시작된 뒤에 정리
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 좌우 나누기 막대(기존 pubSplitter). 왼쪽 비율(%)을 20~80 사이로 바꾼다 */
function useSplitter(initial: number) {
  const [ratio, setRatio] = useState(initial);
  const areaRef = useRef<HTMLDivElement>(null);
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const area = areaRef.current;
    if (!area) return;
    event.preventDefault();
    const rect = area.getBoundingClientRect();
    const move = (e: PointerEvent) => setRatio(Math.min(80, Math.max(20, ((e.clientX - rect.left) / rect.width) * 100)));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return { ratio, setRatio, areaRef, onPointerDown };
}

/** DB 비교(기존 manager/dbCompareMgmt.jsp): 원천 / 대상 DB 의 테이블 컬럼이나 객체를 비교한다 */
export default function DbComparePage() {
  const { databases } = useDatabaseOptions();
  const source = useSide(databases);
  const target = useSide(databases);
  // 대상 스키마는 원천과 같은 이름이 있으면 그것으로(기존 targetChange / sourceSchemaChange)
  const { schema: sourceSchema } = source;
  const { schemas: targetSchemas, setSchema: setTargetSchema } = target;
  useEffect(() => {
    if (sourceSchema && targetSchemas.includes(sourceSchema)) setTargetSchema(sourceSchema);
  }, [sourceSchema, targetSchemas, setTargetSchema]);

  const [objectType, setObjectType] = useState('table');
  const [data, setData] = useState<CompareData | null>(null);
  const [ignoreCase, setIgnoreCase] = useState(true);
  const [compareView, setCompareView] = useState(true);
  const [scrollSync, setScrollSync] = useState(true);
  const scrollSyncRef = useRef(scrollSync);
  scrollSyncRef.current = scrollSync;
  const [searchText, setSearchText] = useState('');
  const [keyword, setKeyword] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<ReportFormat | null>(null);

  const sourceGrid = useRef<DaraGridHandle>(null);
  const targetGrid = useRef<DaraGridHandle>(null);
  const sourceColumnGrid = useRef<DaraGridHandle>(null);
  const targetColumnGrid = useRef<DaraGridHandle>(null);
  const splitter = useSplitter(45);

  const result = useMemo(() => (data ? compareObjectList(data.source, data.target, data.objectType, ignoreCase) : null), [data, ignoreCase]);
  const report = useMemo(() => (data && result
    ? buildReport(result, {
        sourceLabel: data.sourceLabel,
        sourceSchema: data.sourceSchema,
        targetLabel: data.targetLabel,
        targetSchema: data.targetSchema,
        objectType: data.objectType,
        objectTypeName: data.objectTypeName,
        ignoreCase,
        createdAt: data.createdAt,
      })
    : null), [data, result, ignoreCase]);
  const sourceShown = useMemo(() => searchObjects(data?.source ?? [], keyword), [data, keyword]);
  const targetShown = useMemo(() => searchObjects(data?.target ?? [], keyword), [data, keyword]);
  const isTable = data?.objectType === 'table';
  const columns = useMemo(
    () => (detail && isTable ? alignColumns(detail.source?.colList ?? [], detail.target?.colList ?? [], ignoreCase, compareView) : null),
    [detail, isTable, ignoreCase, compareView],
  );

  const types = source.types.length > 0 ? source.types : [{ name: 'Table', contentid: 'table' }];
  const getObjectList = async () => {
    if (!source.vconnid) {
      setError(t('원천 DB 를 고르세요.'));
      return;
    }
    if (!target.vconnid) {
      setError(t('대상 DB 를 고르세요.'));
      return;
    }
    setError(null);
    setLoading(true);
    setDetail(null);
    try {
      const [sourceList, targetList] = await Promise.all([
        fetchObjectMetadata(source.vconnid, objectType, source.schema),
        fetchObjectMetadata(target.vconnid, objectType, target.schema),
      ]);
      const dbName = (vconnid: string) => databases.find((db) => db.vconnid === vconnid)?.vname ?? vconnid;
      setData({
        objectType,
        objectTypeName: types.find((type) => type.contentid === objectType)?.name ?? objectType,
        createdAt: new Date(),
        source: sourceList.map(toMeta),
        target: targetList.map(toMeta),
        sourceLabel: dbName(source.vconnid),
        targetLabel: dbName(target.vconnid),
        sourceSchema: source.schema,
        targetSchema: target.schema,
      });
    } catch (e) {
      setError((e as Error).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  /** 결과에서 고른 이름(비교 키)끼리 비교 */
  const openByKey = (key: string) => {
    if (!result) return;
    setDetail({ source: result.sourceMap.get(key), target: result.targetMap.get(key) });
  };
  /** 목록에서 고른 객체를 같은 이름의 상대와 비교 */
  const openItem = (item: ObjectMeta) => {
    if (!data) return;
    openByKey(ignoreCase || data.objectType === 'table' ? item.name.toUpperCase() : item.name);
  };
  /** Select compare: 두 목록에서 고른 객체끼리 비교(이름이 달라도) */
  const selectCompare = () => {
    if (!data) return;
    const selected = (grid: RefObject<DaraGridHandle | null>, items: ObjectMeta[]) => {
      const id = (grid.current?.grid?.getSelectedRowIds() as unknown[] | undefined)?.[0];
      return id === undefined ? undefined : items.find((item) => item.name === String(id));
    };
    setDetail({ source: selected(sourceGrid, data.source), target: selected(targetGrid, data.target) });
  };
  /** Reverse compare: 원천과 대상을 바꿔 다시 비교 */
  const reverse = () => {
    if (!data) return;
    setDetail(null);
    setData({
      ...data,
      source: data.target,
      target: data.source,
      sourceLabel: data.targetLabel,
      targetLabel: data.sourceLabel,
      sourceSchema: data.targetSchema,
      targetSchema: data.sourceSchema,
    });
  };
  const changeIgnoreCase = (value: boolean) => {
    setIgnoreCase(value);
    setDetail(null);
  };
  /** 결과 다운로드(HTML / Excel / PDF) */
  const resultDownload = async (format: ReportFormat) => {
    if (!report) return;
    setDownloading(format);
    try {
      if (format === 'html') {
        saveFile(reportHtml(report), 'text/html;charset=utf-8', reportFileName(report.meta, 'html'));
      } else if (format === 'excel') {
        saveFile(reportXlsx(report) as BlobPart, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', reportFileName(report.meta, 'xlsx'));
      } else {
        // pdfkit 과 한글 글꼴은 PDF 를 받을 때만 불러온다
        const { createComparePdf, loadPdfFont } = await import('../dbComparePdf');
        const blob = await createComparePdf(report, await loadPdfFont());
        saveFile(blob, 'application/pdf', reportFileName(report.meta, 'pdf'));
      }
    } catch (e) {
      toast.error(t('결과를 만들지 못했습니다: {0}', (e as Error).message));
    } finally {
      setDownloading(null);
    }
  };

  const sideControls = (label: string, side: ReturnType<typeof useSide>, id: string) => (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="sr-only">{label}</legend>
      <DatabaseSelect id={`${id}-db`} label={label} databases={databases} value={side.vconnid} onChange={side.setVconnid} />
      <Select aria-label={t('{0} 스키마', label)} value={side.schema} onChange={(e) => side.setSchema(e.target.value)} className="w-36" disabled={side.schemas.length === 0}>
        {side.schemas.length === 0 && <option value="">{t('스키마')}</option>}
        {side.schemas.map((schema) => <option key={schema} value={schema}>{schema}</option>)}
      </Select>
    </fieldset>
  );
  const sideLabel = (label: string, db?: string, schema?: string) => `${label}${db ? ` ${db}${schema ? `.${schema}` : ''}` : ''}`;
  const remarksDiff = (detail?.source?.remarks ?? '') !== (detail?.target?.remarks ?? '');

  return (
    <section>
      <PageHeader title={t('DB 비교')} description={t('원천과 대상 DB 의 테이블 컬럼이나 뷰 / 함수 같은 객체를 비교합니다. 비교만 하고 DB 는 바꾸지 않습니다.')} />
      <form
        className="mb-2 flex flex-wrap items-center gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void getObjectList();
        }}
      >
        {sideControls(t('원천'), source, 'cmp-source')}
        <span aria-hidden="true" className="text-muted-foreground">↔</span>
        {sideControls(t('대상'), target, 'cmp-target')}
        <Select aria-label={t('객체 유형')} value={objectType} onChange={(e) => setObjectType(e.target.value)} className="w-32">
          {types.map((type) => <option key={type.contentid} value={type.contentid}>{type.name}</option>)}
        </Select>
        <Button type="submit" size="sm" disabled={loading}>
          <GitCompare />
          {loading ? t('비교 중…') : t('비교')}
        </Button>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={scrollSync} onChange={(e) => setScrollSync(e.target.checked)} />
          {t('스크롤 동기화')}
        </label>
      </form>
      {error && <FormAlert type="error">{error}</FormAlert>}

      <div className="relative">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-md bg-background/70">
            <LoadingView label={t('객체 정보를 불러오는 중…')} />
          </div>
        )}
        <div ref={splitter.areaRef} className="flex flex-col gap-3 xl:flex-row xl:gap-0" style={{ '--cmp-left': `${splitter.ratio}%` } as CSSProperties}>
          {/* 왼쪽: 객체 목록 + 비교결과 */}
          <div className="flex min-w-0 flex-col gap-3 xl:w-[var(--cmp-left)] xl:shrink-0">
            <section aria-label={t('객체 목록')} className="rounded-md border p-2">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <form
                  role="search"
                  className="flex items-center gap-1"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setKeyword(searchText);
                  }}
                >
                  <Input aria-label={t('객체 검색')} placeholder={t('이름 / 설명')} value={searchText} onChange={(e) => setSearchText(e.target.value)} className="h-8 w-44" />
                  <Button type="submit" size="sm" variant="outline" aria-label={t('검색')} disabled={!data}>
                    <Search />
                  </Button>
                </form>
                <div className="ml-auto flex flex-wrap items-center gap-3 text-xs">
                  {isTable && (
                    <label className="flex items-center gap-1" title={t('대상에 없는 컬럼을 빈 행(-----)으로 맞춰 보여 줍니다')}>
                      <input type="checkbox" checked={compareView} onChange={(e) => setCompareView(e.target.checked)} />
                      Compare view
                    </label>
                  )}
                  <label className="flex items-center gap-1">
                    <input type="checkbox" checked={ignoreCase} onChange={(e) => changeIgnoreCase(e.target.checked)} />
                    {t('대소문자 무시')}
                  </label>
                  <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={!data} onClick={selectCompare}>Select compare</Button>
                  <Button type="button" size="sm" className="h-7 bg-emerald-600 px-2 text-xs text-white hover:bg-emerald-700" disabled={!data} onClick={reverse}>Reverse compare</Button>
                </div>
              </div>
              <div className="flex gap-2">
                <ObjectGrid
                  gridRef={sourceGrid}
                  other={targetGrid}
                  label={sideLabel(t('원천'), data?.sourceLabel, data?.sourceSchema)}
                  count={`[${sourceShown.length}/${data?.source.length ?? 0}]`}
                  items={sourceShown}
                  objectType={data?.objectType ?? objectType}
                  sync={scrollSyncRef}
                  onPick={openItem}
                />
                <ObjectGrid
                  gridRef={targetGrid}
                  other={sourceGrid}
                  label={sideLabel(t('대상'), data?.targetLabel, data?.targetSchema)}
                  count={`[${targetShown.length}/${data?.target.length ?? 0}]`}
                  items={targetShown}
                  objectType={data?.objectType ?? objectType}
                  sync={scrollSyncRef}
                  onPick={openItem}
                />
              </div>
            </section>

            <DbCompareResult
              key={data ? `${data.createdAt.getTime()}:${data.sourceLabel}` : 'empty'}
              report={report}
              onOpen={openByKey}
              onDownload={(format) => void resultDownload(format)}
              downloading={downloading}
            />
          </div>

          {/* 나누기 막대 */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t('화면 나누기')}
            aria-valuenow={Math.round(splitter.ratio)}
            aria-valuemin={20}
            aria-valuemax={80}
            tabIndex={0}
            className="hidden w-2 shrink-0 cursor-col-resize rounded hover:bg-border focus-visible:bg-border xl:block"
            onPointerDown={splitter.onPointerDown}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft') splitter.setRatio((value) => Math.max(20, value - 2));
              if (event.key === 'ArrowRight') splitter.setRatio((value) => Math.min(80, value + 2));
            }}
          />

          {/* 오른쪽: 비교 정보 */}
          <section aria-label={t('비교 정보')} className="flex min-w-0 flex-1 flex-col gap-2 rounded-md border p-2">
            <p className="text-sm">
              {t('비교 정보 :')}
              <span className="pl-1.5 font-mono font-semibold">{detail ? `${detail.source?.name ?? ''} <-> ${detail.target?.name ?? ''}` : ''}</span>
            </p>
            {!detail && <p className="text-sm text-muted-foreground">{t('객체 목록이나 비교결과에서 객체를 고르면 자세히 비교합니다.')}</p>}
            {detail && columns && (
              <div className="flex gap-2">
                <ColumnGrid gridRef={sourceColumnGrid} other={targetColumnGrid} label={t('원천')} remarks={detail.source?.remarks ?? ''} remarksDiff={remarksDiff} rows={columns.source} />
                <ColumnGrid gridRef={targetColumnGrid} other={sourceColumnGrid} label={t('대상')} remarks={detail.target?.remarks ?? ''} remarksDiff={remarksDiff} rows={columns.target} />
              </div>
            )}
            {detail && !columns && (
              <LazyDiffViewer label={t('DDL 비교(왼쪽 원천, 오른쪽 대상)')} original={detail.source?.createScript ?? ''} modified={detail.target?.createScript ?? ''} className="h-[640px] rounded border" />
            )}
          </section>
        </div>
      </div>
    </section>
  );
}
