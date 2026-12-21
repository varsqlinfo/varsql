import type { LucideIcon } from 'lucide-react';
import type { Authority } from '@/common/types/user';
import { Check, ChevronDown, Database, ExternalLink, LogOut, Moon, Settings, Shield, Sun, UserRound, Wrench } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';

export type ScreenArea = 'user' | 'manager' | 'admin' | 'guest' | 'preferences';

export interface ScreenLink {
  area: ScreenArea;
  to: string;
  label: string;
  icon: LucideIcon;
}

/** 권한별로 갈 수 있는 화면(기존 세션의 varsql.user.screen: 관리자 → 관리자 / 매니저 / 사용자) */
export function screenLinks(has: (...roles: Authority[]) => boolean): ScreenLink[] {
  const links: ScreenLink[] = [];
  if (has('ADMIN', 'MANAGER', 'USER')) links.push({ area: 'user', to: '/user', label: t('사용자 화면'), icon: Database });
  if (has('ADMIN', 'MANAGER')) links.push({ area: 'manager', to: '/manager', label: t('매니저'), icon: Wrench });
  if (has('ADMIN')) links.push({ area: 'admin', to: '/admin', label: t('관리자'), icon: Shield });
  return links;
}

/** 경로로 현재 화면 구하기 */
export function currentArea(pathname: string): ScreenArea {
  if (pathname.startsWith('/admin')) return 'admin';
  if (pathname.startsWith('/manager')) return 'manager';
  if (pathname.startsWith('/user/preferences')) return 'preferences';
  if (pathname.startsWith('/guest')) return 'guest';
  return 'user';
}

interface UserMenuProps {
  fullname?: string;
  uid?: string;
  screens: ScreenLink[];
  area: ScreenArea;
  canUsePreferences: boolean;
  /** SQL 작업 화면에서는 열린 DB 탭을 유지하도록 새 탭으로 연다(기존 popup_yn=y) */
  newTab: boolean;
  dark: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
}

const ITEM_CLASS = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent [&_svg]:size-4 [&_svg]:shrink-0';

/**
 * 상단 사용자 정보 드롭다운(기존 header.jsp 의 사용자 이름 메뉴).
 * 키보드: Enter / Space / ↓ 로 열고 ↑ ↓ Home End 로 이동, Esc 로 닫고 버튼으로 초점 복귀.
 */
export function UserMenu({ fullname, uid, screens, area, canUsePreferences, newTab, dark, onToggleTheme, onLogout }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const initial = (fullname || uid || '?').trim().charAt(0).toUpperCase();
  // 화면이 하나뿐이면 목록을 보이지 않는다(기존: 2개 이상일 때만)
  const showScreens = screens.length > 1;

  const items = () => Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role^=menuitem]') ?? []);
  const focusAt = (index: number) => {
    const nodes = items();
    if (nodes.length > 0) nodes[(index + nodes.length) % nodes.length].focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    focusAt(0);
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const close = (focusButton = true) => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  };

  const target = newTab ? '_blank' : undefined;
  const newTabMark = newTab && (
    <>
      <ExternalLink className="ml-auto size-3! text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">{t('(새 탭에서 열림)')}</span>
    </>
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('사용자 메뉴: {0}', fullname ?? '')}
        data-testid="login-user"
        className="flex h-8 items-center gap-2 rounded-full py-1 pr-2 pl-1 text-sm transition-colors hover:bg-accent aria-expanded:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">{initial}</span>
        <span className="hidden max-w-40 truncate font-medium sm:inline">{fullname}</span>
        <ChevronDown className={cn('size-3.5 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={listRef}
          id={menuId}
          role="menu"
          aria-label={t('사용자 메뉴')}
          className="absolute top-full right-0 z-40 mt-1.5 w-60 origin-top-right menu-pop rounded-lg border bg-card p-1 text-card-foreground shadow-lg"
          onKeyDown={(event) => {
            const nodes = items();
            const index = nodes.indexOf(document.activeElement as HTMLElement);
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              close();
            } else if (event.key === 'ArrowDown') {
              event.preventDefault();
              focusAt(index + 1);
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              focusAt(index - 1);
            } else if (event.key === 'Home') {
              event.preventDefault();
              focusAt(0);
            } else if (event.key === 'End') {
              event.preventDefault();
              focusAt(nodes.length - 1);
            } else if (event.key === 'Tab') {
              close(false);
            }
          }}
        >
          <div className="flex items-center gap-2.5 px-2 py-2">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{initial}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{fullname}</p>
              <p className="truncate text-xs text-muted-foreground">{uid}</p>
            </div>
          </div>
          <Separator />
          {showScreens && (
            <div role="group" aria-label={t('화면')}>
              <p className="px-2 pt-1.5 pb-1 text-[11px] font-medium text-muted-foreground">{t('화면')}</p>
              {screens.map((screen) => {
                const active = screen.area === area;
                return (
                  <Link
                    key={screen.area}
                    to={screen.to}
                    role="menuitem"
                    aria-current={active ? 'page' : undefined}
                    target={active ? undefined : target}
                    className={cn(ITEM_CLASS, active && 'font-medium')}
                    onClick={() => close(false)}
                  >
                    <screen.icon className={cn(!active && 'text-muted-foreground')} />
                    {screen.label}
                    {active ? <Check className="ml-auto size-3.5!" aria-hidden="true" /> : newTabMark}
                  </Link>
                );
              })}
              <Separator />
            </div>
          )}
          {canUsePreferences && (
            <Link
              to="/user/preferences"
              role="menuitem"
              aria-current={area === 'preferences' ? 'page' : undefined}
              target={area === 'preferences' ? undefined : target}
              className={ITEM_CLASS}
              onClick={() => close(false)}
            >
              <Settings className="text-muted-foreground" />
              {t('환경설정')}
              {area !== 'preferences' && newTabMark}
            </Link>
          )}
          <button type="button" role="menuitem" className={ITEM_CLASS} onClick={onToggleTheme}>
            {dark ? <Sun className="text-muted-foreground" /> : <Moon className="text-muted-foreground" />}
            {dark ? t('밝은 테마') : t('어두운 테마')}
          </button>
          {!canUsePreferences && !showScreens && <UserRoundHint />}
          <Separator />
          <button
            type="button"
            role="menuitem"
            className={cn(ITEM_CLASS, 'text-destructive')}
            onClick={() => {
              close(false);
              onLogout();
            }}
          >
            <LogOut />
            {t('로그아웃')}
          </button>
        </div>
      )}
    </div>
  );
}

function Separator() {
  return <div role="separator" className="-mx-1 my-1 h-px bg-border" />;
}

/** 승인 대기(GUEST) 사용자 안내 */
function UserRoundHint() {
  return (
    <p className="flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground">
      <UserRound className="size-3.5" aria-hidden="true" />
      {t('승인 대기 중인 계정입니다.')}
    </p>
  );
}
