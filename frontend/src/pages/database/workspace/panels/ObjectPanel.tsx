import type { DaraGridOptions } from '@daracl/grid-react';
import type { PanelComponentProps } from '@daracl/layout/react';
import type { DbObjectItem, ServiceMenuItem } from '../apis';
import type { SqlKind } from '../tools/sqlGen';
import type { UserTemplate, UserTemplateGroup } from '../tools/userTemplates';
import type { MenuEntry } from '@/common/components/ui/menu';
import { DaraGrid } from '@daracl/grid-react';
import { Database, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useInitialFitFields } from '@/common/components/grid/fitFields';
import { GRID_SEARCH, WORKSPACE_GRID_BODY, WORKSPACE_GRID_STYLE } from '@/common/components/grid/gridSearch';
import { Button } from '@/common/components/ui/button';
import { DialogBackdropLock } from '@/common/components/ui/dialog';
import { ContextMenu } from '@/common/components/ui/menu';
import { useHorizontalWheel } from '@/common/hooks/useHorizontalWheel';
import { t } from '@/common/i18n';
import { copyText } from '@/common/utils/clipboard';
import { cn } from '@/common/utils/cn';
import { fetchServiceMenu } from '../apis';
import { fetchPreference } from '../apis/tools';
import { invalidateObjectMeta, loadObjectColumns, loadObjectList } from '../objectMetaCache';
import { invalidateCompletion } from '../sqlCompletion';
import { defaultSchemaOf, isReadOnlyOf, qualifiedName, schemaListOf, useWorkspace } from '../store';
import { ObjectDataExportDialog, TemplateResultDialog } from '../tools/ObjectDialogs';
import { countObjectSql, generateSql, SQL_KIND_LABEL, TABLE_SQL_KINDS, VIEW_SQL_KINDS } from '../tools/sqlGen';
import { TableDataEditDialog } from '../tools/TableDataEditDialog';
import { generateFromTemplate, parseUserTemplates } from '../tools/userTemplates';

interface MenuState {
  x: number;
  y: number;
  name: string;
}

/** 컬럼 없이 만드는 SQL */
const NO_COLUMN_KINDS = new Set<SqlKind>(['selectStar', 'selectCount', 'drop']);

/** 테이블 / 뷰처럼 컬럼이 있는 객체 */
const COLUMN_TYPES = new Set(['table', 'view']);
/** 그리드 위쪽(스키마 줄 42 + 객체 유형 탭 줄 30) 높이 */
const HEAD_HEIGHT = 72;

/** 객체 목록 그리드(객체명 / 설명) */
const OBJECT_FIELDS = [
  { name: 'name', label: t('객체명'), width: 160 },
  { name: 'remarks', label: t('설명'), width: 160 },
];

/** 객체 조회 SQL(테이블 / 뷰 이름 누름). 건수는 실행 시 limit 으로 자른다 */
export function selectObjectSql(name: string): string {
  return `select * from ${name}`;
}

type GridCell = { item?: { name?: string }; field?: { name?: string } };

/** 객체 목록(기존 _ui.dbSchemaObject 의 목록 부분). 위쪽 탭: 객체 유형, 그리드 search: 이름 검색, 클릭: 메타 정보(테이블 / 뷰 이름은 SELECT 결과) */
export function ObjectPanel({ panel }: PanelComponentProps) {
  const conuid = useWorkspace((state) => state.conuid);
  const selectObject = useWorkspace((state) => state.selectObject);
  const editorInsert = useWorkspace((state) => state.editorInsert);
  const runSql = useWorkspace((state) => state.runSql);
  const info = useWorkspace((state) => state.info);
  const schema = useWorkspace((state) => state.schema);
  const limit = useWorkspace((state) => state.limit);
  const setSchema = useWorkspace((state) => state.setSchema);
  const defaultSchema = defaultSchemaOf(info);
  const schemaList = schemaListOf(info);
  const readOnly = isReadOnlyOf(info);
  /** SQL 에 쓰는 이름(기본 스키마가 아니면 스키마.이름) */
  const sqlName = (name: string) => qualifiedName(name, schema, defaultSchema);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [exportTarget, setExportTarget] = useState<string | null>(null);
  /** 데이터 수정 창을 연 테이블 */
  const [editTarget, setEditTarget] = useState<string | null>(null);
  /** 사용자 템플릿(설정 > DB 설정 > 객체 메뉴 템플릿). 메뉴를 열 때마다 다시 읽어 설정 변경을 반영한다 */
  const [userTemplates, setUserTemplates] = useState<UserTemplateGroup[]>([]);
  const [templateResult, setTemplateResult] = useState<{ title: string; value: string; language: string } | null>(null);

  const [menus, setMenus] = useState<ServiceMenuItem[]>([]);
  const [objectType, setObjectType] = useState<string>('');
  const [objects, setObjects] = useState<DbObjectItem[]>([]);
  const [loading, setLoading] = useState(false);
  const tabListRef = useHorizontalWheel<HTMLDivElement>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchServiceMenu(conuid).then((list) => {
      if (!active) return;
      setMenus(list);
      setObjectType(list.find((item) => item.contentid === 'table')?.contentid ?? list[0]?.contentid ?? '');
    }).catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [conuid]);

  const load = useCallback(async (refresh = false) => {
    if (!objectType) return;
    setLoading(true);
    setError(null);
    try {
      // 새로 읽으면 편집기 자동완성 정보와 읽어 둔 메타 정보(컬럼, DDL)도 다시 읽게 한다
      if (refresh) {
        invalidateCompletion(conuid);
        invalidateObjectMeta(conuid);
      }
      setObjects(await loadObjectList(conuid, objectType, schema, refresh));
    } catch (e) {
      setObjects([]);
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [conuid, objectType, schema]);

  useEffect(() => {
    void load();
  }, [load]);

  const gridItems = useMemo(() => objects.map((item) => ({ name: item.name, remarks: item.remarks ?? '' })), [objects]);
  // 위 스키마 줄과 유형 탭 줄 높이를 뺀다
  const gridHeight = Math.max(80, Math.floor(panel.height) - HEAD_HEIGHT);
  // 컬럼 넓이 : 처음 그릴 때 패널 넓이에 맞춘다(그 뒤에는 그대로 — 좁히면 가로 스크롤)
  const objectFields = useInitialFitFields(OBJECT_FIELDS, panel.width);

  const insertSql = async (kind: SqlKind, name: string) => {
    try {
      // select * / count / drop 은 컬럼이 필요 없다
      const columns = NO_COLUMN_KINDS.has(kind) ? [] : await loadObjectColumns(conuid, objectType, name, schema);
      editorInsert?.(`${generateSql(kind, sqlName(name), columns)}\n`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const loadUserTemplates = useCallback(() => {
    fetchPreference(conuid, 'main.contextmenu.serviceobject')
      .then((value) => setUserTemplates(parseUserTemplates(value)))
      .catch(() => setUserTemplates([]));
  }, [conuid]);

  useEffect(() => {
    loadUserTemplates();
  }, [loadUserTemplates]);

  const openMenu = (state: MenuState) => {
    loadUserTemplates();
    setMenu(state);
  };

  const runTemplate = async (group: UserTemplateGroup, template: UserTemplate, name: string) => {
    try {
      const columns = await loadObjectColumns(conuid, objectType, name, schema);
      const item = objects.find((object) => object.name === name);
      const result = await generateFromTemplate(conuid, template, { name: sqlName(name), remarks: item?.remarks ?? '' }, columns);
      if (!result.ok) {
        toast.error(t('템플릿 오류({0} / {1}): {2}', group.name, template.name, result.error));
        return;
      }
      if (template.viewMode === 'editor' && editorInsert) {
        editorInsert(`${result.value}\n`);
        return;
      }
      setTemplateResult({ title: `${name} · ${template.name}`, value: result.value, language: /java/i.test(group.name + template.name) ? 'java' : 'sql' });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  /** 테이블 / 뷰 SELECT 실행 → 결과 패널 */
  const runSelect = (name: string, count = false) => {
    void runSql(count ? countObjectSql(sqlName(name)) : selectObjectSql(sqlName(name)));
    if (panel.layout.getPanel('sqlData')) panel.layout.activatePanel('sqlData');
  };

  /** 복사(기존 copy): 객체 이름 */
  const copyName = (name: string) => {
    copyText(name).then(() => toast.success(t('복사했습니다.')), () => toast.error(t('복사하지 못했습니다.')));
  };

  // 그리드 콜백은 고정하고(다시 만들지 않게) 최신 값은 ref 로 읽는다
  const actions = useRef({ objectType, selectObject, editorInsert, runSelect, openMenu });
  actions.current = { objectType, selectObject, editorInsert, runSelect, openMenu };
  const onCellClick = useMemo(() => (info: GridCell) => {
    const name = info?.item?.name;
    // 객체명 칸을 눌렀을 때만 메타 정보를 바꾼다(설명 칸 · 우클릭은 바꾸지 않는다). 데이터 조회는 더블클릭
    if (!name || info.field?.name !== 'name') return;
    const { objectType: type, selectObject: select } = actions.current;
    select({ objectType: type, name });
  }, []);
  const onCellDblClick = useMemo(() => (info: GridCell) => {
    const name = info?.item?.name;
    if (!name) return;
    const { objectType: type, runSelect: run } = actions.current;
    // 객체명을 더블클릭하면 테이블 / 뷰는 SELECT 결과를 본다
    if (info.field?.name === 'name' && COLUMN_TYPES.has(type)) run(name);
  }, []);
  const gridOptions = useMemo(() => ({
    body: WORKSPACE_GRID_BODY,
    // 이름 검색은 그리드 search 기능(머리글 검색 아이콘 / Ctrl+F)
    search: GRID_SEARCH,
    // 셀 여러 개 선택(끌기 / Shift / Ctrl, Ctrl+C 복사)
    selectionMode: 'multiCell',
    // 우클릭: 그리드 메뉴 대신 이 화면의 메뉴를 띄운다
    contextMenu: {
      items: [],
      beforeActivate: (info: GridCell, ctx?: { evt?: MouseEvent }) => {
        const name = info?.item?.name;
        const evt = ctx?.evt;
        if (!name || !evt) return;
        actions.current.openMenu({ x: evt.clientX, y: evt.clientY, name });
      },
    },
  }) as DaraGridOptions, []);

  /**
   * 객체 우클릭 메뉴(기존 varsql.db.ui.js 컨텍스트 메뉴와 같은 구성).
   * 테이블: 이름 / 데이터 보기 ▸ / 데이터 수정(읽기 전용 접속은 없음) / 복사 / sql ▸ / 사용자 템플릿 ▸ / 내보내기 ▸ / 새로고침.
   * 뷰: 이름 / 데이터 보기 ▸ / 복사 / sql ▸(select * / select column) / 사용자 템플릿 ▸. 그 밖의 객체: 이름 / 복사.
   */
  const menuItems = (name: string): MenuEntry[] => {
    const hasColumns = COLUMN_TYPES.has(objectType);
    const isTable = objectType === 'table';
    const noEditor = !editorInsert;
    return [
      { label: name, heading: true },
      { label: '', divider: true },
      ...(hasColumns
        ? [{
            label: t('데이터 보기'),
            children: [
              { label: t('데이터'), onSelect: () => runSelect(name) },
              { label: t('건수'), onSelect: () => runSelect(name, true) },
            ],
          }]
        : []),
      // 데이터 수정은 테이블만(뷰는 수정 대상이 아니다). 읽기 전용 접속에서는 메뉴를 내지 않는다
      ...(isTable && !readOnly ? [{ label: t('데이터 수정'), onSelect: () => setEditTarget(name) }] : []),
      { label: t('복사'), onSelect: () => copyName(name) },
      ...(hasColumns
        ? [
            { label: '', divider: true },
            {
              label: 'sql',
              // 편집기가 없으면 넣을 곳이 없다(기존 disableItemKey sql_create)
              disabled: noEditor,
              children: (isTable ? TABLE_SQL_KINDS : VIEW_SQL_KINDS).map((kind) => ({ label: SQL_KIND_LABEL[kind], onSelect: () => void insertSql(kind, name), disabled: noEditor })),
            },
            // 사용자 템플릿 그룹(mybatis, java …)
            ...userTemplates.map((group) => ({
              label: group.name,
              children: group.templates.map((template) => ({
                label: template.viewMode === 'editor' ? template.name : t('{0} 보기', template.name),
                onSelect: () => void runTemplate(group, template, name),
              })),
            })),
          ]
        : []),
      ...(isTable
        ? [
            { label: '', divider: true },
            { label: t('내보내기'), children: [{ label: t('데이터 내보내기'), onSelect: () => setExportTarget(name) }] },
          ]
        : []),
      { label: '', divider: true },
      { label: t('새로고침'), onSelect: () => void load(true) },
    ];
  };

  return (
    <div className="flex h-full flex-col" style={{ height: panel.height }}>
      {/* 스키마(기존 db-schema: 기본 스키마 버튼 + 스키마 이름 + 목록). 스키마가 둘 이상일 때만 고른다 */}
      <div className="flex h-[42px] shrink-0 items-center gap-1 px-2 pt-2 pb-1.5">
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0"
          aria-label={t('기본 스키마 보기')}
          title={t('기본 스키마 보기')}
          disabled={!defaultSchema || schema === defaultSchema}
          onClick={() => setSchema(defaultSchema)}
        >
          <Database />
        </Button>
        {/* 스키마가 하나면 고를 것이 없으니 읽기 전용 입력으로 보인다 */}
        {schemaList.length < 2
          ? (
              <input
                aria-label={t('스키마')}
                data-testid="schema-select"
                readOnly
                className="h-7 min-w-0 flex-1 rounded-md border border-input bg-muted/40 px-1.5 text-xs outline-none"
                value={schema === defaultSchema ? `${schema} (${t('기본')})` : schema}
              />
            )
          : (
              <select
                aria-label={t('스키마')}
                data-testid="schema-select"
                className="h-7 min-w-0 flex-1 rounded-md border border-input bg-background px-1.5 text-xs"
                value={schema}
                onChange={(e) => setSchema(e.target.value)}
              >
                {(schemaList.includes(schema) ? schemaList : [schema, ...schemaList]).map((item) => (
                  <option key={item} value={item}>{item === defaultSchema ? `${item} (${t('기본')})` : item}</option>
                ))}
              </select>
            )}
      </div>
      {/* 객체 유형은 기존 화면과 같이 탭으로 */}
      <div className="flex h-[30px] shrink-0 items-end gap-1 border-b px-1">
        <div ref={tabListRef} role="tablist" aria-label={t('객체 유형')} className="scrollbar-none flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto">
          {menus.map((menu) => {
            const active = objectType === menu.contentid;
            return (
              <div
                key={menu.contentid}
                className={cn(
                  'relative top-px flex h-7 shrink-0 items-center rounded-t-md border border-b-0 text-xs whitespace-nowrap',
                  active ? 'bg-background font-medium text-foreground' : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {/* 새로고침은 지금 보고 있는 객체 유형의 이름 앞에 둔다 */}
                {active && (
                  <button
                    type="button"
                    className="ml-1 flex size-5 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-3.5"
                    aria-label={t('새로고침')}
                    title={t('새로고침')}
                    onClick={() => void load(true)}
                  >
                    <RefreshCw className={cn(loading && 'animate-spin')} />
                  </button>
                )}
                <button type="button" role="tab" aria-selected={active} className={cn('h-full pr-2.5', active ? 'pl-1' : 'pl-2.5')} onClick={() => setObjectType(menu.contentid)}>
                  {menu.name}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      {error && <p role="alert" className="px-2 text-xs text-destructive">{error}</p>}
      <div className="min-h-0 flex-1" data-testid="object-list">
        <DaraGrid
          key={objectType}
          items={gridItems}
          fields={objectFields}
          height={gridHeight}
          gridStyle={WORKSPACE_GRID_STYLE}
          options={gridOptions}
          onCellClick={onCellClick}
          onCellDblClick={onCellDblClick}
        />
        {!loading && !error && objects.length === 0 && <p className="px-1.5 text-xs text-muted-foreground">{t('객체가 없습니다.')}</p>}
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} label={t('{0} 메뉴', menu.name)} items={menuItems(menu.name)} onClose={() => setMenu(null)} />}
      {templateResult && (
        <TemplateResultDialog
          open
          title={templateResult.title}
          value={templateResult.value}
          language={templateResult.language}
          onClose={() => setTemplateResult(null)}
          onInsert={editorInsert ?? undefined}
        />
      )}
      {/* 내보내기는 입력하던 내용을 잃지 않게 바깥을 눌러도 닫지 않는다 */}
      <DialogBackdropLock>
        <ObjectDataExportDialog conuid={conuid} open={exportTarget !== null} onClose={() => setExportTarget(null)} objectName={exportTarget ?? ''} schema={schema} maxExportCount={info.maxExportCount} />
      </DialogBackdropLock>
      {/* 고치던 값을 잃지 않게 바깥을 눌러도 닫지 않는다 */}
      <DialogBackdropLock>
        <TableDataEditDialog conuid={conuid} objectName={editTarget} schema={schema} limit={limit} onClose={() => setEditTarget(null)} />
      </DialogBackdropLock>
    </div>
  );
}
