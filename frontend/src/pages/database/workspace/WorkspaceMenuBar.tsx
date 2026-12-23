import type { RefObject } from 'react';
import type { LayoutView } from 'varsql-layout';
import type { EditorCommand } from './store';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { DialogBackdropLock } from '@/common/components/ui/dialog';
import { MenuButton } from '@/common/components/ui/menu';
import { t } from '@/common/i18n';
import { openWindow } from '@/common/utils/popup';
import { PANEL_TITLES, PLUGIN_PANELS } from './layoutStorage';
import { useWorkspace } from './store';
import { AboutVarsqlDialog, openTextDiffWindow } from './tools/AboutDialogs';
import { DbPreferencesDialog } from './tools/DbPreferencesDialog';
import { ErdDialog } from './tools/ErdDialog';
import { DdlExportDialog, SpecExportDialog, TableDataExportDialog } from './tools/ExportDialogs';
import { MultiDbSqlDialog } from './tools/MultiDbSqlDialog';
import { DbInfoDialog, FileImportDialog } from './tools/ObjectDialogs';
import { ColumnSearchDialog, DdlConvertDialog, GenTableDialog } from './tools/UtilDialogs';
import { DB_CLOSE_EVENT, workspaceHandle } from './workspaceHandles';

type ToolDialog = 'spec' | 'ddl' | 'tableData' | 'genTable' | 'ddlConvert' | 'columnSearch' | 'erd' | 'multiDb' | 'import' | 'prefs' | 'info' | 'about' | null;

/** 오른쪽 아래에 붙여 열 패널(게시판은 기존 화면에서 별도 영역이었다) */
const EXTRA_PANELS: Record<string, { component: string; title: string }> = {
  ...PLUGIN_PANELS,
  board: { component: 'board', title: PANEL_TITLES.board },
};

/**
 * SQL 작업 화면 상단 메뉴(기존 database/_templates/header.jsp 와 같은 파일 / 편집 / 검색 / 도구 / 도움말 + 오른쪽 게시판).
 * 기존에 없던 항목(SQL 파일 목록, SQL 실행 / 포맷, 바꾸기)은 같은 메뉴 안에 둔다.
 */
export function WorkspaceMenuBar({ layoutRef }: { layoutRef: RefObject<LayoutView | null> }) {
  const conuid = useWorkspace((state) => state.conuid);
  const setTheme = useWorkspace((state) => state.setTheme);
  const info = useWorkspace((state) => state.info);
  const editorCommand = useWorkspace((state) => state.editorCommand);
  const editorInsert = useWorkspace((state) => state.editorInsert);
  const [dialog, setDialog] = useState<ToolDialog>(null);

  const command = (name: EditorCommand) => () => {
    if (!editorCommand) {
      toast.error(t('SQL 편집기 패널이 열려 있지 않습니다.'));
      return;
    }
    editorCommand(name);
  };

  /** 패널이 있으면 앞으로, 없으면 결과 패널 옆(없으면 오른쪽)에 탭으로 연다 */
  const openPanel = (id: string) => {
    const layout = layoutRef.current;
    const panel = EXTRA_PANELS[id];
    if (!layout || !panel) return;
    if (layout.getPanel(id)) {
      layout.activatePanel(id);
      return;
    }
    const anchor = layout.getPanel('sqlData') ? { targetId: 'sqlData', position: 'center' as const } : { position: 'right' as const };
    layout.addPanel({ id, component: panel.component, title: panel.title, closable: true }, anchor);
    layout.activatePanel(id);
  };

  const resetLayout = async () => {
    if (!await confirmDialog({ title: t('레이아웃 초기화'), message: t('패널 배치를 처음 상태로 되돌릴까요?'), confirmLabel: t('초기화') })) return;
    layoutRef.current?.reset();
    toast.success(t('레이아웃을 초기화했습니다.'));
  };

  /** 파일 > 닫기(기존 parent.userMain.activeClose): 이 DB 탭을 닫는다. 저장하지 않은 SQL 이 있으면 묻는다 */
  const closeDb = async () => {
    const dirty = workspaceHandle(conuid)?.dirtyCount() ?? 0;
    if (dirty > 0 && !await confirmDialog({ title: t('닫기'), message: t('저장하지 않은 SQL 탭이 {0}개 있습니다. 저장하지 않고 닫을까요?', dirty), confirmLabel: t('닫기') })) return;
    window.dispatchEvent(new CustomEvent(DB_CLOSE_EVENT, { detail: conuid }));
  };

  /** 게시판 새로 고침(기존 database-board-refresh-btn): 열려 있으면 다시 그린다 */
  const refreshBoard = () => {
    const layout = layoutRef.current;
    if (!layout?.getPanel('board')) {
      openPanel('board');
      return;
    }
    const anchor = layout.getPanel('sqlData') ? { targetId: 'sqlData', position: 'center' as const } : { position: 'right' as const };
    layout.removePanel('board');
    layout.addPanel({ id: 'board', component: EXTRA_PANELS.board.component, title: EXTRA_PANELS.board.title, closable: true }, anchor);
    layout.activatePanel('board');
  };

  const insert = (text: string) => {
    if (!editorInsert) {
      toast.error(t('SQL 편집기 패널이 열려 있지 않습니다.'));
      return;
    }
    editorInsert(text);
    setDialog(null);
  };

  return (
    <>
      <nav aria-label={t('SQL 작업 메뉴')} className="flex h-8 shrink-0 items-center gap-0.5 overflow-x-auto overflow-y-hidden border-b px-1">
        {/* 1단계 메뉴는 기존 화면처럼 아래 화살표 없이 */}
        <MenuButton
          caret={false}
          label={t('파일')}
          items={[
            { label: t('새 파일'), onSelect: command('new') },
            { label: t('SQL 파일 목록'), onSelect: command('open') },
            { label: t('저장'), shortcut: 'Ctrl+S', onSelect: command('save') },
            { label: t('모두 저장'), shortcut: 'Ctrl+Shift+S', onSelect: command('saveAll') },
            { label: '', divider: true },
            { label: t('가져오기...'), onSelect: () => setDialog('import') },
            { label: '', divider: true },
            { label: t('새창보기'), onSelect: () => void openWindow(window.location.href, { width: 1600 }) },
            { label: '', divider: true },
            { label: t('닫기'), onSelect: () => void closeDb() },
          ]}
        />
        <MenuButton
          caret={false}
          label={t('편집')}
          items={[
            { label: t('실행 취소'), shortcut: 'Ctrl+Z', onSelect: command('undo') },
            { label: t('다시 실행'), shortcut: 'Ctrl+Y', onSelect: command('redo') },
            { label: '', divider: true },
            { label: t('SQL 실행'), shortcut: 'Ctrl+Enter', onSelect: command('run') },
            { label: t('SQL 포맷'), shortcut: 'Shift+Alt+F', onSelect: command('format') },
          ]}
        />
        <MenuButton
          caret={false}
          label={t('검색')}
          items={[
            { label: t('찾기'), shortcut: 'Ctrl+F', onSelect: command('find') },
            { label: t('바꾸기'), shortcut: 'Ctrl+H', onSelect: command('replace') },
          ]}
        />
        <MenuButton
          caret={false}
          label={t('도구')}
          items={[
            // 기존 header.jsp 와 같이 2레벨에 마우스를 올리면 옆에 3레벨이 열린다
            {
              label: t('내보내기'),
              children: [
                { label: t('테이블 명세서'), onSelect: () => setDialog('spec') },
                { label: 'DDL', onSelect: () => setDialog('ddl') },
                { label: t('데이터'), onSelect: () => setDialog('tableData') },
              ],
            },
            { label: '', divider: true },
            {
              label: t('컴포넌트보기'),
              children: [
                { label: t('용어집'), onSelect: () => openPanel('glossary') },
                { label: 'History', onSelect: () => openPanel('history') },
                { label: t('게시판'), onSelect: () => openPanel('board') },
              ],
            },
            { label: '', divider: true },
            {
              label: t('테마설정'),
              children: [
                // 이 DB 탭의 테마(DB 마다 따로 저장)
                { label: 'light', onSelect: () => setTheme('light') },
                { label: 'dark', onSelect: () => setTheme('dark') },
              ],
            },
            { label: 'Text Diff', onSelect: openTextDiffWindow },
            { label: '', divider: true },
            { label: t('레이아웃 초기화'), onSelect: () => void resetLayout() },
            { label: '', divider: true },
            {
              label: t('유틸리티'),
              children: [
                { label: t('테이블 생성'), onSelect: () => setDialog('genTable') },
                { label: t('멀티 DB SQL 실행'), onSelect: () => setDialog('multiDb') },
                { label: t('테이블 DDL 변환'), onSelect: () => setDialog('ddlConvert') },
                { label: t('테이블 컬럼 조회'), onSelect: () => setDialog('columnSearch') },
                { label: t('ERD 보기'), onSelect: () => setDialog('erd') },
              ],
            },
            { label: '', divider: true },
            { label: t('설정'), onSelect: () => setDialog('prefs') },
          ]}
        />
        <MenuButton
          caret={false}
          label={t('도움말')}
          items={[
            { label: t('DB 정보'), onSelect: () => setDialog('info') },
            { label: t('VARSQL 정보'), onSelect: () => setDialog('about') },
          ]}
        />
        <span className="ml-auto hidden min-w-0 truncate px-2 sm:block text-xs text-muted-foreground">{`${info.vname} · ${info.type}`}</span>
        {/* 기존 화면 오른쪽의 게시판 / 새로 고침 버튼 */}
        <button type="button" className="inline-flex h-7 shrink-0 items-center rounded px-2 text-xs whitespace-nowrap hover:bg-accent" onClick={() => openPanel('board')}>
          {t('게시판')}
        </button>
        <button type="button" aria-label={t('게시판 새로 고침')} title={t('게시판 새로 고침')} className="inline-flex size-7 shrink-0 items-center justify-center rounded hover:bg-accent [&_svg]:size-3.5" onClick={refreshBoard}>
          <RefreshCw />
        </button>
      </nav>
      {/* 상단 메뉴의 대화상자는 바깥을 눌러도 닫히지 않는다(입력하던 내용을 잃지 않게). 열 때만 그려서 닫으면 입력 상태를 비운다 */}
      <DialogBackdropLock>
        {dialog === 'erd' && <ErdDialog conuid={conuid} open onClose={() => setDialog(null)} />}
        {dialog === 'spec' && <SpecExportDialog conuid={conuid} open onClose={() => setDialog(null)} />}
        {dialog === 'ddl' && <DdlExportDialog conuid={conuid} open onClose={() => setDialog(null)} />}
        {dialog === 'tableData' && <TableDataExportDialog conuid={conuid} open onClose={() => setDialog(null)} maxExportCount={info.maxExportCount} />}
        {dialog === 'genTable' && <GenTableDialog conuid={conuid} open onClose={() => setDialog(null)} dbType={info.type} onInsert={insert} />}
        {dialog === 'ddlConvert' && <DdlConvertDialog conuid={conuid} open onClose={() => setDialog(null)} onInsert={insert} />}
        {dialog === 'columnSearch' && <ColumnSearchDialog conuid={conuid} open onClose={() => setDialog(null)} />}
        {dialog === 'multiDb' && <MultiDbSqlDialog conuid={conuid} open onClose={() => setDialog(null)} limit={info.limitSelectRow || 1000} />}
        {dialog === 'import' && <FileImportDialog conuid={conuid} open onClose={() => setDialog(null)} />}
        {dialog === 'prefs' && <DbPreferencesDialog conuid={conuid} open onClose={() => setDialog(null)} />}
        {dialog === 'info' && <DbInfoDialog conuid={conuid} open onClose={() => setDialog(null)} info={info} />}
        {dialog === 'about' && <AboutVarsqlDialog open onClose={() => setDialog(null)} />}
      </DialogBackdropLock>
    </>
  );
}
