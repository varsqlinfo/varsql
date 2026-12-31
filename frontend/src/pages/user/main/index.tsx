import type { ConnectionItem, ConnectionTabMode } from './apis';
import { Database, RotateCw, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { choiceDialog, confirmDialog } from '@/common/components/ConfirmDialog';
import { ErrorBoundary } from '@/common/components/ErrorBoundary';
import { EmptyView, ErrorView, LoadingView } from '@/common/components/StatusView';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { DB_BLOCK_EVENT } from '@/common/ws/useUserRealtime';
import { HEADER_SLOT_ID } from '@/layouts/MainLayout';
import { DB_CLOSE_EVENT, workspaceHandle } from '@/pages/database/workspace/workspaceHandles';
import { fetchConnections, fetchConnectionTabs, moveTabParams, reorder, saveConnectionTab } from './apis';

// SQL 작업 화면(Monaco, 그리드)은 DB 를 처음 열 때 불러온다
const DatabaseWorkspace = lazy(async () => import('@/pages/database/workspace'));

/**
 * 사용자 메인(기존 user/userMain.jsp). 상단 바(VarSQL 옆)의 데이터베이스 선택에서 DB 를 고르면 탭으로 SQL 작업 화면을 띄운다.
 * 열린 탭은 숨겨도 그대로 두어 Editor 내용과 결과를 유지한다(기존 iframe 탭과 같음).
 * 처음에는 보고 있던 탭만 불러오고, 다른 탭은 처음 누를 때 불러온다(저장된 탭이 많아도 처음 로드가 가볍다).
 * 탭 목록 / 순서 / 마지막에 보던 탭은 서버에 저장해(기존 connTabInfo) 다시 로그인하거나 새로 고쳐도 그대로 연다.
 */
/** 새로 고침 키(F5, Ctrl/⌘+F5, Ctrl/⌘+R) */
export function isRefreshKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  if (e.altKey) return false;
  if (e.key === 'F5') return true;
  return (e.ctrlKey || e.metaKey) && (e.key === 'r' || e.key === 'R');
}

/** 글자를 입력하는 칸인지(편집기 Monaco 는 자기 메뉴를 쓰므로 뺀다) */
function isTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement) || target.closest('.monaco-editor')) return false;
  if (target instanceof HTMLTextAreaElement || target.isContentEditable) return true;
  return target instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'].includes(target.type);
}

export default function UserMainPage() {
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<ConnectionItem[]>([]);
  const [active, setActive] = useState<string | null>(null);
  // DB 목록 / 저장된 탭을 다 읽었는지(그 전에는 가운데 로딩 표시)
  const [loaded, setLoaded] = useState(false);
  // 한 번이라도 본 탭(작업 화면을 만든 탭). 보지 않은 탭은 누를 때 만든다
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    if (!active) return;
    setVisited((prev) => (prev.has(active) ? prev : new Set(prev).add(active)));
  }, [active]);

  // 상단 바의 자리(MainLayout 이 먼저 그린다)
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHeaderSlot(document.getElementById(HEADER_SLOT_ID));
  }, []);

  // DB 목록과 저장해 둔 탭(순서, 마지막에 보던 탭)을 함께 읽는다
  useEffect(() => {
    let alive = true;
    Promise.all([fetchConnections(), fetchConnectionTabs().catch(() => [])])
      .then(([list, tabs]) => {
        if (!alive) return;
        setConnections(list);
        const restored = tabs
          .map((tab) => list.find((item) => item.conuid === tab.conuid))
          .filter((item): item is ConnectionItem => Boolean(item));
        setOpened(restored);
        const viewed = tabs.find((tab) => tab.viewYn && restored.some((item) => item.conuid === tab.conuid));
        setActive(viewed?.conuid ?? restored[0]?.conuid ?? null);
        setLoaded(true);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  /** 탭 상태 저장(실패해도 화면은 그대로 쓴다) */
  const persist = (conuid: string, mode: ConnectionTabMode, extra?: { prevConuid?: string; firstConuid?: string }) => {
    saveConnectionTab(conuid, mode, extra).catch((e: Error) => console.warn('DB 탭 저장 실패', mode, e.message));
  };

  const activate = (conuid: string) => {
    if (active === conuid) return;
    setActive(conuid);
    persist(conuid, 'view');
  };

  const open = (item: ConnectionItem) => {
    if (opened.some((tab) => tab.conuid === item.conuid)) {
      activate(item.conuid);
      return;
    }
    // 새 탭은 맨 뒤에(앞 탭 = 지금 마지막 탭)
    persist(item.conuid, 'add', { prevConuid: opened.at(-1)?.conuid ?? '' });
    setOpened([...opened, item]);
    setActive(item.conuid);
  };

  const close = (conuid: string) => {
    const next = opened.filter((tab) => tab.conuid !== conuid);
    persist(conuid, 'del');
    setOpened(next);
    // 다시 열면 새로 불러온다
    setVisited((prev) => {
      if (!prev.has(conuid)) return prev;
      const rest = new Set(prev);
      rest.delete(conuid);
      return rest;
    });
    if (active === conuid) {
      const nextActive = next.at(-1)?.conuid ?? null;
      setActive(nextActive);
      if (nextActive) persist(nextActive, 'view');
    }
  };

  // DB 하나만 새로 고침(기존 viewDb(item, true) 의 iframe 다시 읽기): 그 탭의 작업 화면만 새로 만든다
  const [reloadSeq, setReloadSeq] = useState<Record<string, number>>({});
  const reload = async (tab: ConnectionItem) => {
    const handle = workspaceHandle(tab.conuid);
    const dirty = handle?.dirtyCount() ?? 0;
    if (dirty > 0 && handle) {
      const choice = await choiceDialog({
        title: t('{0} 새로 고침', tab.name),
        message: t('저장하지 않은 SQL 탭이 {0}개 있습니다. 저장하고 새로 고칠까요?', dirty),
        confirmLabel: t('저장 후 새로 고침'),
        secondaryLabel: t('저장하지 않고 새로 고침'),
      });
      if (choice === 'cancel') return;
      if (choice === 'confirm') {
        try {
          await handle.saveAll();
        } catch (e) {
          toast.error(t('저장하지 못했습니다: {0}', (e as Error).message));
          return;
        }
      }
    } else if (!(await confirmDialog({ title: t('{0} 새로 고침', tab.name), message: t('이 데이터베이스 화면을 다시 불러올까요?'), confirmLabel: t('새로 고침') }))) {
      return;
    }
    // 실행 중인 SQL 은 취소하고 다시 부른다(기존 databaseReqCancel)
    await handle?.cancelRunning().catch(() => undefined);
    setReloadSeq((seq) => ({ ...seq, [tab.conuid]: (seq[tab.conuid] ?? 0) + 1 }));
  };

  // F5 / Ctrl+F5 / Ctrl+R: 페이지 전체가 아니라 보고 있는 DB 만 다시 부른다(기존 VARSQL.unload('top') → userMain.pageRefresh).
  // 열린 DB 가 없으면 브라우저 새로 고침 그대로. 브라우저 주소창의 새로 고침 버튼은 막을 수 없다.
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const activeTabRef = useRef<ConnectionItem | undefined>(undefined);
  activeTabRef.current = opened.find((tab) => tab.conuid === active);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // F11 : 브라우저의 전체 화면으로 바뀌지 않게 한다(SQL 편집기에서는 SQL 실행 키). 편집기가 받도록 전파는 막지 않는다
      if (e.key === 'F11') {
        e.preventDefault();
        return;
      }
      if (!isRefreshKey(e)) return;
      const tab = activeTabRef.current;
      if (!tab) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      void reloadRef.current(tab);
    };
    // 편집기(Monaco)보다 먼저 받도록 capture 단계에서
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  // 브라우저 기본 마우스 메뉴(뒤로 / 새로 고침 / 검사 …)를 띄우지 않는다. 화면이 만든 메뉴(그리드, 객체 목록, 편집기)는
  // 각자 먼저 처리하므로 그대로 뜬다. 글자 입력 칸은 붙여넣기를 쓸 수 있게 기본 메뉴를 둔다.
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      if (isTextInput(e.target)) return;
      e.preventDefault();
    };
    window.addEventListener('contextmenu', onContextMenu);
    return () => window.removeEventListener('contextmenu', onContextMenu);
  }, []);

  // 탭 끌어 옮기기(기존 pubTab 의 moveTab)
  const [dragging, setDragging] = useState<string | null>(null);
  const moveTo = (target: string) => {
    if (!dragging || dragging === target) return;
    const next = reorder(opened, dragging, target);
    if (next === opened) return;
    setOpened(next);
    persist(dragging, 'moveTab', moveTabParams(next.map((tab) => tab.conuid), dragging));
  };

  // 관리자가 이 사용자의 DB 사용을 막으면 목록과 탭에서 뺀다(기존 userMain.blockTab)
  const closeRef = useRef(close);
  closeRef.current = close;
  const connectionsRef = useRef(connections);
  connectionsRef.current = connections;
  useEffect(() => {
    const onBlock = (event: Event) => {
      const conuid = (event as CustomEvent<string>).detail;
      const blocked = connectionsRef.current.find((item) => item.conuid === conuid);
      if (!blocked) return;
      toast.warning(t('{0} 사용이 차단되었습니다.', blocked.name));
      setConnections((list) => list.filter((item) => item.conuid !== conuid));
      closeRef.current(conuid);
    };
    window.addEventListener(DB_BLOCK_EVENT, onBlock);
    return () => window.removeEventListener(DB_BLOCK_EVENT, onBlock);
  }, []);

  // 작업 화면 메뉴의 파일 > 닫기(기존 parent.userMain.activeClose): 탭의 X 와 같다
  useEffect(() => {
    const onClose = (event: Event) => closeRef.current((event as CustomEvent<string>).detail);
    window.addEventListener(DB_CLOSE_EVENT, onClose);
    return () => window.removeEventListener(DB_CLOSE_EVENT, onClose);
  }, []);

  const dbSelect = (
    <label className="ml-1 flex min-w-0 items-center gap-1.5 text-xs">
      <Database className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <select
        aria-label={t('데이터베이스 선택')}
        data-testid="connection-select"
        className="h-7 w-44 min-w-0 rounded-md border border-input bg-background px-1.5 text-xs sm:w-56"
        value={active ?? ''}
        onChange={(e) => {
          const item = connections.find((connection) => connection.conuid === e.target.value);
          if (item) open(item);
        }}
      >
        <option value="" disabled>{connections.length > 0 ? t('데이터베이스 선택') : t('사용할 수 있는 DB 없음')}</option>
        {connections.map((item) => <option key={item.conuid} value={item.conuid}>{`${item.name} (${item.type})`}</option>)}
      </select>
    </label>
  );

  return (
    <div className="flex h-full">
      {headerSlot && createPortal(dbSelect, headerSlot)}
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-9 shrink-0 items-end gap-0.5 overflow-x-auto overflow-y-hidden border-b bg-sidebar px-1.5" role="tablist">
          {opened.map((tab) => (
            <div
              key={tab.conuid}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                setDragging(tab.conuid);
              }}
              onDragOver={(e) => {
                if (dragging) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                moveTo(tab.conuid);
                setDragging(null);
              }}
              onDragEnd={() => setDragging(null)}
              data-testid="db-tab"
              title={tab.name}
              className={cn('flex h-7 shrink-0 items-center gap-1 rounded-t-md border border-b-0 px-2.5 text-xs', dragging === tab.conuid && 'opacity-50', active === tab.conuid ? 'relative top-px bg-background font-medium' : 'border-transparent text-muted-foreground hover:bg-sidebar-accent hover:text-foreground')}
            >
              <button type="button" role="tab" aria-selected={active === tab.conuid} onClick={() => activate(tab.conuid)}>{tab.name}</button>
              <button type="button" aria-label={t('{0} 새로 고침', tab.name)} title={t('새로 고침')} className="rounded p-0.5 hover:bg-accent" onClick={() => void reload(tab)}>
                <RotateCw className="size-3" />
              </button>
              <button type="button" aria-label={t('{0} 닫기', tab.name)} className="rounded p-0.5 hover:bg-accent" onClick={() => close(tab.conuid)}>
                <X className="size-3" />
              </button>
            </div>
          ))}
        </div>
        <div className="relative min-h-0 flex-1">
          {error && <ErrorView title={t('데이터베이스 목록을 불러오지 못했습니다.')} message={error} onRetry={() => window.location.reload()} />}
          {!error && !loaded && <LoadingView label={t('데이터베이스 목록 불러오는 중…')} />}
          {!error && loaded && opened.length === 0 && (
            <EmptyView
              icon={<Database />}
              title={connections.length > 0 ? t('열린 데이터베이스가 없습니다.') : t('사용할 수 있는 데이터베이스가 없습니다.')}
              description={connections.length > 0 ? t('상단의 데이터베이스 선택에서 DB 를 고르세요.') : t('관리자에게 데이터베이스 권한을 요청하세요.')}
            />
          )}
          {opened.filter((tab) => visited.has(tab.conuid)).map((tab) => (
            <div key={`${tab.conuid}:${reloadSeq[tab.conuid] ?? 0}`} className={cn('absolute inset-0', active !== tab.conuid && 'invisible')} role="tabpanel">
              {/* 이 DB 화면의 오류는 여기서 멈춘다(다른 DB 탭과 상단 메뉴는 그대로 동작) */}
              <ErrorBoundary title={t('{0} 화면에 오류가 났습니다.', tab.name)}>
                <Suspense fallback={<LoadingView label={t('작업 화면 불러오는 중…')} detail={tab.name} />}>
                  <DatabaseWorkspace conuid={tab.conuid} name={tab.name} active={active === tab.conuid} />
                </Suspense>
              </ErrorBoundary>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
