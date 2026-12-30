import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { ArrowLeft, ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, matchPath, NavLink, Outlet, useLocation } from 'react-router';
import { Drawer } from '@/common/components/ui/drawer';
import { useIsDesktop } from '@/common/hooks/useMediaQuery';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';

export interface SideMenuItem {
  to: string;
  label: string;
  icon?: LucideIcon;
  /** 정확히 같은 경로일 때만 선택 표시(첫 화면처럼 하위 경로가 다른 메뉴인 경우) */
  end?: boolean;
}

export interface SideMenuGroup {
  label: string;
  icon?: LucideIcon;
  items: SideMenuItem[];
}

export type SideMenu = SideMenuItem | SideMenuGroup;

interface SideMenuLayoutProps {
  /** 메뉴 영역 이름(스크린 리더) */
  label: string;
  title: string;
  menus: SideMenu[];
  backTo?: { to: string; label: string };
  /** 화면에 들어올 때 하위 메뉴 그룹을 모두 접어 둔다(이전에 펼친 그룹과 현재 화면의 그룹도 접힌 채로 시작 — 매니저 / 관리자) */
  groupsClosedAtStart?: boolean;
}

export function isGroup(menu: SideMenu): menu is SideMenuGroup {
  return 'items' in menu;
}

/** 경로가 메뉴 항목에 해당하는지(NavLink 의 선택 표시와 같은 규칙) */
export function matchesItem(item: SideMenuItem, pathname: string) {
  return matchPath({ path: item.to, end: item.end ?? false }, pathname) != null;
}

const STORAGE_PREFIX = 'varsql.sidemenu.';

interface MenuState {
  /** 메뉴 전체를 아이콘만 보이게 접었는지 */
  collapsed: boolean;
  /** 사용자가 펼친 / 접은 그룹(그룹 이름 → 펼침 여부) */
  groups: Record<string, boolean>;
}

function readState(key: string, groupsClosed: boolean): MenuState {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_PREFIX + key) ?? '{}') as Partial<MenuState>;
    return { collapsed: value.collapsed === true, groups: groupsClosed ? {} : value.groups ?? {} };
  } catch {
    return { collapsed: false, groups: {} };
  }
}

const ITEM_CLASS = 'group/item flex h-8 items-center gap-2 rounded-md px-2 text-sm text-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&_svg]:size-4 [&_svg]:shrink-0';
const ACTIVE_CLASS = 'bg-sidebar-accent font-medium text-foreground';

function MenuLink({ item, collapsed, nested }: { item: SideMenuItem; collapsed: boolean; nested?: boolean }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) => cn(
        ITEM_CLASS,
        collapsed && 'justify-center px-0',
        nested && 'relative h-7 pl-3 text-[13px]',
        isActive && ACTIVE_CLASS,
        isActive && nested && 'before:absolute before:inset-y-1.5 before:-left-px before:w-0.5 before:rounded-full before:bg-primary',
      )}
    >
      {Icon && !nested && <Icon className="text-muted-foreground group-aria-[current=page]/item:text-foreground" />}
      {!collapsed && <span className="truncate">{item.label}</span>}
    </NavLink>
  );
}

function MenuGroup({ group, open, active, collapsed, onToggle }: { group: SideMenuGroup; open: boolean; active: boolean; collapsed: boolean; onToggle: () => void }) {
  const panelId = useId();
  const Icon = group.icon;
  return (
    <div role="group" aria-label={group.label}>
      <button
        type="button"
        aria-expanded={collapsed ? undefined : open}
        aria-controls={collapsed ? undefined : panelId}
        title={collapsed ? group.label : undefined}
        aria-label={collapsed ? t('{0} (메뉴 펼치기)', group.label) : undefined}
        className={cn(ITEM_CLASS, 'w-full', collapsed && 'justify-center px-0', active && 'font-medium text-foreground', collapsed && active && ACTIVE_CLASS)}
        onClick={onToggle}
      >
        {Icon && <Icon className={cn('text-muted-foreground', active && 'text-foreground')} />}
        {!collapsed && (
          <>
            <span className="flex-1 truncate text-left">{group.label}</span>
            <ChevronRight className={cn('size-3.5! text-muted-foreground transition-transform duration-200', open && 'rotate-90')} aria-hidden="true" />
          </>
        )}
      </button>
      {!collapsed && (
        <div id={panelId} className={cn('grid transition-[grid-template-rows] duration-200 ease-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
          <div className="overflow-hidden">
            <div className="my-0.5 ml-[17px] flex flex-col gap-0.5 border-l pl-2" inert={!open}>
              {group.items.map((item) => <MenuLink key={item.to} item={item} collapsed={false} nested />)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 왼쪽 메뉴 + 본문 화면 틀(관리자 / 매니저 / 환경설정, 기존 _templates/left.jsp) */
export function SideMenuLayout({ label, title, menus, backTo, groupsClosedAtStart = false }: SideMenuLayoutProps) {
  const { pathname } = useLocation();
  const [state, setState] = useState(() => readState(label, groupsClosedAtStart));

  useEffect(() => {
    localStorage.setItem(STORAGE_PREFIX + label, JSON.stringify(state));
  }, [label, state]);

  // 다른 화면에서 들어온 경우에도 현재 메뉴가 속한 그룹은 펼친다(기존: 선택된 메뉴 그룹에 in)
  const activeGroup = menus.find((menu) => isGroup(menu) && menu.items.some((item) => matchesItem(item, pathname)))?.label;
  const shownPath = useRef(pathname);
  useEffect(() => {
    // 접어 두고 시작하는 메뉴 : 들어온 화면에서는 펼치지 않고, 그 뒤 화면을 옮기면 그 화면의 그룹을 펼친다
    const moved = shownPath.current !== pathname;
    shownPath.current = pathname;
    if (groupsClosedAtStart && !moved) return;
    if (activeGroup && (groupsClosedAtStart ? state.groups[activeGroup] !== true : state.groups[activeGroup] === false)) {
      setState((prev) => ({ ...prev, groups: { ...prev.groups, [activeGroup]: true } }));
    }
    // 경로가 바뀔 때만 확인한다(사용자가 현재 그룹을 접는 것은 허용)
  }, [activeGroup, pathname]);

  const isDesktop = useIsDesktop();
  const [drawerOpen, setDrawerOpen] = useState(false);
  // 좁은 화면: 메뉴를 고르면(경로가 바뀌면) 서랍을 닫는다
  useEffect(() => setDrawerOpen(false), [pathname]);

  // 메뉴 접기(아이콘만)는 데스크톱 너비에서만
  const collapsed = state.collapsed && isDesktop;
  const isOpen = (group: SideMenuGroup) => state.groups[group.label] ?? (!groupsClosedAtStart && group.label === activeGroup);
  const toggleGroup = (group: SideMenuGroup) => setState((prev) => (collapsed
    // 접힌 메뉴에서 그룹을 누르면 메뉴를 펼치고 그 그룹을 연다
    ? { collapsed: false, groups: { ...prev.groups, [group.label]: true } }
    : { ...prev, groups: { ...prev.groups, [group.label]: !isOpen(group) } }));

  const activeLabel = menus.flatMap((menu) => (isGroup(menu) ? menu.items : [menu])).find((item) => matchesItem(item, pathname))?.label;
  const iconButton = 'grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

  const menuList = (
    <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-x-hidden overflow-y-auto px-2 pb-2">
      {menus.map((menu) => (isGroup(menu)
        ? <MenuGroup key={menu.label} group={menu} open={isOpen(menu)} active={menu.label === activeGroup} collapsed={collapsed} onToggle={() => toggleGroup(menu)} />
        : <MenuLink key={menu.to} item={menu} collapsed={collapsed} />))}
    </div>
  );
  const backLink = backTo && (
    <div className="shrink-0 border-t p-2">
      <Link
        to={backTo.to}
        title={collapsed ? backTo.label : undefined}
        aria-label={collapsed ? backTo.label : undefined}
        className={cn(ITEM_CLASS, 'text-muted-foreground', collapsed && 'justify-center px-0')}
      >
        <ArrowLeft />
        {!collapsed && backTo.label}
      </Link>
    </div>
  );

  return (
    <div className="flex h-full min-h-0">
      {isDesktop
        ? (
            <nav
              aria-label={label}
              className={cn('flex shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200', collapsed ? 'w-14' : 'w-56')}
            >
              <div className={cn('flex h-11 shrink-0 items-center gap-1 px-2', collapsed && 'justify-center')}>
                {!collapsed && <p className="flex-1 truncate px-2 text-xs font-semibold tracking-wide text-muted-foreground">{title}</p>}
                <button
                  type="button"
                  className={iconButton}
                  aria-label={collapsed ? t('메뉴 펼치기') : t('메뉴 접기')}
                  title={collapsed ? t('메뉴 펼치기') : t('메뉴 접기')}
                  aria-expanded={!collapsed}
                  onClick={() => setState((prev) => ({ ...prev, collapsed: !prev.collapsed }))}
                >
                  {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
                </button>
              </div>
              {menuList}
              {backLink}
            </nav>
          )
        : (
            <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} label={label}>
              <nav aria-label={label} className="flex min-h-0 flex-1 flex-col">
                <div className="flex h-11 shrink-0 items-center gap-1 px-2">
                  <p className="flex-1 truncate px-2 text-xs font-semibold tracking-wide text-muted-foreground">{title}</p>
                  <button type="button" className={iconButton} aria-label={t('메뉴 닫기')} title={t('메뉴 닫기')} onClick={() => setDrawerOpen(false)}>
                    <X className="size-4" />
                  </button>
                </div>
                {menuList}
                {backLink}
              </nav>
            </Drawer>
          )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!isDesktop && (
          <div className="flex h-10 shrink-0 items-center gap-2 border-b bg-sidebar px-2">
            <button
              type="button"
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-sm hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-expanded={drawerOpen}
              aria-haspopup="dialog"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu className="size-4" />
              {t('메뉴')}
            </button>
            {activeLabel && <span className="truncate text-sm text-muted-foreground">{activeLabel}</span>}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-auto">
          <div className="mx-auto max-w-[1600px] p-3 sm:p-5">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}

/** 각 화면 제목 */
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end gap-2 border-b pb-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  );
}
