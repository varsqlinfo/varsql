import type { DaraGridHandle, DaraGridOptions } from '@daracl/grid-react';
import type { PanelComponentProps } from '@daracl/layout/react';
import type { ColumnInfo } from '../apis';
import type { ColumnSqlKind } from '../tools/sqlGen';
import type { UserTemplate, UserTemplateGroup } from '../tools/userTemplates';
import type { MenuEntry } from '@/common/components/ui/menu';
import { DaraGrid } from '@daracl/grid-react';
import { RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useInitialFitFields } from '@/common/components/grid/fitFields';
import { GRID_SEARCH, WORKSPACE_GRID_BODY, WORKSPACE_GRID_STYLE } from '@/common/components/grid/gridSearch';
import { selectedRowIds } from '@/common/components/grid/gridSelection';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { ContextMenu } from '@/common/components/ui/menu';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { fetchPreference } from '../apis/tools';
import { invalidateObjectMeta, loadObjectColumns, loadObjectDdl, useObjectMetaVersion } from '../objectMetaCache';
import { invalidateCompletion } from '../sqlCompletion';
import { defaultSchemaOf, qualifiedName, useWorkspace } from '../store';
import { TemplateResultDialog } from '../tools/ObjectDialogs';
import { COLUMN_SQL_KINDS, generateColumnSql } from '../tools/sqlGen';
import { generateFromTemplate, parseUserTemplates } from '../tools/userTemplates';

// width 는 비율이다. 처음 그릴 때 패널 넓이에 맞춰 나눈다(useInitialFitFields)
const COLUMN_FIELDS = [
  { name: 'name', label: t('컬럼'), width: 140 },
  { name: 'typeAndLength', label: t('유형'), width: 110 },
  { name: 'nullable', label: 'Null', width: 50 },
  { name: 'constraints', label: t('제약'), width: 60 },
  { name: 'defaultVal', label: t('기본값'), width: 80 },
  { name: 'comment', label: t('설명'), width: 160 },
];

type GridRow = Record<string, unknown>;
/** 메타 정보 탭(기존 Column / DDL 탭) */
type MetaTab = 'column' | 'ddl';
const META_TABS: { id: MetaTab; label: string }[] = [{ id: 'column', label: 'Column' }, { id: 'ddl', label: 'DDL' }];
/** 탭 줄 높이 */
const HEAD_HEIGHT = 26;
interface MenuState {
  x: number;
  y: number;
  /** 우클릭한 행의 컬럼명 */
  name?: string;
}

/** 그리드에서 고른 컬럼(선택한 행 → 없으면 우클릭한 행), 컬럼 목록 순서대로 */
export function pickColumns(columns: ColumnInfo[], selectedNames: unknown[], clicked?: string): ColumnInfo[] {
  const names = new Set(selectedNames.map(String));
  if (clicked && !names.has(clicked)) {
    names.clear();
    names.add(clicked);
  }
  return columns.filter((column) => names.has(column.name));
}

/** 선택한 객체의 메타 정보(기존 _ui.dbObjectMetadata): Column 탭(컬럼 + 우클릭 메뉴, 기존 rowOptions.contextMenu), DDL 탭(생성 스크립트) */
export function MetadataPanel({ panel }: PanelComponentProps) {
  const conuid = useWorkspace((state) => state.conuid);
  const selectedObject = useWorkspace((state) => state.selectedObject);
  const schema = useWorkspace((state) => state.schema);
  const defaultSchema = useWorkspace((state) => defaultSchemaOf(state.info));
  const editorInsert = useWorkspace((state) => state.editorInsert);
  const [columns, setColumns] = useState<ColumnInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [userTemplates, setUserTemplates] = useState<UserTemplateGroup[]>([]);
  const [templateResult, setTemplateResult] = useState<{ title: string; value: string; language: string } | null>(null);
  const gridRef = useRef<DaraGridHandle>(null);
  // 탭은 객체를 바꿔도 그대로 둔다(기존 activeTabInfo)
  const [tab, setTab] = useState<MetaTab>('column');
  const [ddl, setDdl] = useState<{ key: string; script: string; error?: string } | null>(null);

  // 새로 고침하면 바뀐다(객체 목록의 새로 고침, 아래 새로 고침 버튼)
  const metaVersion = useObjectMetaVersion();

  // 컬럼 정보는 처음 한 번만 서버에서 읽고, 그 뒤에는 읽어 둔 것을 쓴다(objectMetaCache)
  useEffect(() => {
    if (!selectedObject) return undefined;
    let active = true;
    setError(null);
    loadObjectColumns(conuid, selectedObject.objectType, selectedObject.name, schema)
      .then((list) => active && setColumns(list))
      .catch((e: Error) => {
        if (!active) return;
        setColumns([]);
        setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [conuid, selectedObject, schema, metaVersion]);

  // DDL 은 탭을 볼 때만 읽는다(기존과 같다). 객체가 바뀌면 다시 읽는다(읽어 둔 것이 있으면 그것을 쓴다)
  const ddlKey = selectedObject ? [conuid, schema, selectedObject.objectType, selectedObject.name, metaVersion].join('|') : '';
  useEffect(() => {
    if (tab !== 'ddl' || !selectedObject || !ddlKey) return undefined;
    let active = true;
    loadObjectDdl(conuid, selectedObject.objectType, selectedObject.name, schema)
      .then((script) => active && setDdl({ key: ddlKey, script }))
      .catch((e: Error) => active && setDdl({ key: ddlKey, script: '', error: e.message }));
    return () => {
      active = false;
    };
  }, [tab, ddlKey, conuid, selectedObject, schema]);
  const currentDdl = ddl?.key === ddlKey ? ddl : null;

  // 사용자 템플릿(설정 main.contextmenu.serviceobject): 메뉴를 열 때마다 다시 읽는다
  const loadUserTemplates = useCallback(() => {
    fetchPreference(conuid, 'main.contextmenu.serviceobject')
      .then((value) => setUserTemplates(parseUserTemplates(value)))
      .catch(() => setUserTemplates([]));
  }, [conuid]);

  const objectType = selectedObject?.objectType ?? '';
  // SQL / 템플릿에 쓰는 이름(기본 스키마가 아니면 스키마.이름, 기존 getTableName)
  const tableName = selectedObject ? qualifiedName(selectedObject.name, schema, defaultSchema) : '';

  const openMenuRef = useRef((state: MenuState) => {
    setMenu(state);
  });
  openMenuRef.current = (state: MenuState) => {
    if (objectType === 'table') loadUserTemplates();
    setMenu(state);
  };
  const gridOptions = useMemo(() => ({
    body: WORKSPACE_GRID_BODY,
    rowIdField: 'name',
    // 셀 여러 개 선택(끌기 / Shift / Ctrl). 메뉴의 컬럼은 선택 영역의 행(기존 getSelectionItem)
    selectionMode: 'multiCell',
    search: GRID_SEARCH,
    // 그리드 메뉴 틀(빈 목록)은 CSS(.dg-contextmenu:empty)로 숨기고 이 화면의 메뉴를 띄운다
    contextMenu: {
      items: [],
      beforeActivate: (info: { item?: GridRow }, ctx?: { evt?: MouseEvent }) => {
        const evt = ctx?.evt;
        if (!evt) return;
        openMenuRef.current({ x: evt.clientX, y: evt.clientY, name: info?.item?.name == null ? undefined : String(info.item.name) });
      },
    },
  }) as unknown as DaraGridOptions, []);

  /** 고른 컬럼(셀이 실제로 선택된 행 → 없으면 우클릭한 행). Ctrl 로 1, 3 행을 고르면 2 행은 빠진다 */
  const selectedColumns = (clicked?: string) => pickColumns(columns, selectedRowIds(gridRef.current?.grid), clicked);

  const insertText = (text: string) => {
    if (!text) return;
    if (!editorInsert) {
      toast.info(t('SQL 편집기를 먼저 여세요.'));
      return;
    }
    editorInsert(text);
  };

  const runTemplate = async (group: UserTemplateGroup, template: UserTemplate, picked: ColumnInfo[]) => {
    const result = await generateFromTemplate(conuid, template, { name: tableName }, picked);
    if (!result.ok) {
      toast.error(t('템플릿 오류({0} / {1}): {2}', group.name, template.name, result.error));
      return;
    }
    if (template.viewMode === 'editor' && editorInsert) {
      editorInsert(`${result.value}\n`);
      return;
    }
    setTemplateResult({ title: `${tableName} · ${template.name}`, value: result.value, language: /java/i.test(group.name + template.name) ? 'java' : 'sql' });
  };

  const menuItems = (state: MenuState): MenuEntry[] => {
    const picked = selectedColumns(state.name);
    const none = picked.length === 0;
    const copy: MenuEntry = { label: 'Copy', shortcut: 'Ctrl+C', onSelect: () => gridRef.current?.grid?.copyData() };
    // 뷰: Copy / Select query
    if (objectType === 'view') {
      return [copy, { label: 'Select query', disabled: none, onSelect: () => insertText(`${generateColumnSql('select', tableName, picked)}\n`) }];
    }
    // 테이블 외(함수 / 인덱스 …): Copy 만
    if (objectType !== 'table') return [copy];
    return [
      copy,
      { label: t('컬럼명 추가'), disabled: none, onSelect: () => insertText(picked.map((column) => column.name).join(', ')) },
      { label: '', divider: true },
      {
        label: 'sql',
        disabled: none,
        children: COLUMN_SQL_KINDS.map((kind: ColumnSqlKind) => ({ label: kind, onSelect: () => insertText(`${generateColumnSql(kind, tableName, picked)}\n`) })),
      },
      // 사용자 템플릿 그룹(설정 > 객체 메뉴 템플릿)
      ...userTemplates.map((group) => ({
        label: group.name,
        disabled: none,
        children: group.templates.map((template) => ({ label: template.name, onSelect: () => void runTemplate(group, template, picked) })),
      })),
    ];
  };

  const height = Math.max(80, Math.floor(panel.height) - HEAD_HEIGHT);
  // 컬럼 넓이 : 처음 그릴 때 패널 넓이에 맞춘다(그 뒤에는 그대로 — 좁히면 가로 스크롤)
  const columnFields = useInitialFitFields(COLUMN_FIELDS, panel.width);

  return (
    <div className="flex h-full flex-col" style={{ height: panel.height }}>
      {!selectedObject && (
        <div className="flex h-7 shrink-0 items-center px-2 text-xs text-muted-foreground" data-testid="metadata-title">{t('객체를 선택하세요.')}</div>
      )}
      {selectedObject && (
        <div role="tablist" aria-label={t('메타 정보')} className="flex h-[26px] shrink-0 items-end gap-0.5 border-b px-1">
          {META_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={cn('rounded-t border border-b-0 px-2.5 py-0.5 text-xs', tab === item.id ? 'bg-background font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
            >
              {item.label}
            </button>
          ))}
          {error && <span role="alert" className="ml-2 truncate self-center text-xs text-destructive">{error}</span>}
          <button
            type="button"
            className="mb-0.5 ml-auto inline-flex size-5 shrink-0 items-center justify-center self-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label={t('메타 정보 새로고침')}
            title={t('메타 정보 새로고침')}
            onClick={() => {
              // 편집기 자동완성도 새 컬럼 정보를 읽게 한다
              invalidateCompletion(conuid);
              invalidateObjectMeta(conuid, { objectType: selectedObject.objectType, name: selectedObject.name, schema });
            }}
          >
            <RefreshCw className="size-3.5" />
          </button>
        </div>
      )}
      {selectedObject && tab === 'column' && (
        <DaraGrid ref={gridRef} items={columns as unknown as GridRow[]} fields={columnFields} height={height} gridStyle={WORKSPACE_GRID_STYLE} options={gridOptions} />
      )}
      {selectedObject && tab === 'ddl' && (
        <div role="tabpanel" className="min-h-0" style={{ height }} data-testid="metadata-ddl">
          {currentDdl?.error
            ? <p role="alert" className="p-2 text-xs text-destructive">{currentDdl.error}</p>
            : currentDdl
              ? <LazyCodeViewer value={currentDdl.script} language="sql" label={`${selectedObject.name} DDL`} className="h-full" />
              : <p className="p-2 text-xs text-muted-foreground">{t('불러오는 중…')}</p>}
        </div>
      )}
      {menu && <ContextMenu x={menu.x} y={menu.y} label={t('메타 정보 메뉴')} items={menuItems(menu)} onClose={() => setMenu(null)} />}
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
    </div>
  );
}
