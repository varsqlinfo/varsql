import { Database } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { readUserTheme, THEME_EVENT, USER_THEME_KEY } from '@/common/hooks/useDarkMode';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { useUserRealtime } from '@/common/ws/useUserRealtime';
import { homePath, useUserStore } from '@/stores/user';
import { FullscreenButton } from './FullscreenButton';
import { NoteAlarm } from './NoteAlarm';
import { currentArea, screenLinks, UserMenu } from './UserMenu';

/** 상단 바의 화면별 도구 자리(VarSQL 로고 옆) */
export const HEADER_SLOT_ID = 'varsql-header-slot';

/** 현재 화면 이름(로고 옆) */
const AREA_LABEL: Partial<Record<ReturnType<typeof currentArea>, string>> = {
  manager: t('매니저'),
  admin: t('관리자'),
  preferences: t('환경설정'),
};

/** 로그인 후 공통 화면 틀(상단 바 + 본문) */
export default function MainLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, hasAuthority } = useUserStore();
  const canUsePreferences = hasAuthority('ADMIN', 'MANAGER', 'USER');
  const area = currentArea(location.pathname);
  // SQL 작업 화면에서는 열린 DB 탭을 유지하도록 다른 화면을 새 탭으로 연다(기존 화면과 같음)
  const onUserMain = location.pathname === '/user';
  // 사용자 테마(사용자 메뉴에서 바꾼다): 상단 바와, 본문 테마를 따로 정하지 않은 화면에 쓴다
  const [dark, setDark] = useState(() => readUserTheme() === 'dark');
  // 본문 테마(SQL 작업 화면이 보고 있는 DB 의 테마로 정한다). null 이면 사용자 테마
  const [screenTheme, setScreenTheme] = useState<'light' | 'dark' | null>(null);
  const screenDark = screenTheme ? screenTheme === 'dark' : dark;

  useEffect(() => {
    localStorage.setItem(USER_THEME_KEY, dark ? 'dark' : 'light');
  }, [dark]);

  // 문서(html)는 본문 테마를 따른다. 대화상자 / 메뉴(body 에 그리는 것)도 본문과 같다
  useEffect(() => {
    document.documentElement.classList.toggle('dark', screenDark);
    // @daracl grid / form 도 같은 테마로
    document.documentElement.dataset.daraclTheme = screenDark ? 'dark' : 'light';
  }, [screenDark]);

  // SQL 작업 화면이 정하는 본문 테마(보고 있는 DB 의 도구 > 테마설정)
  useEffect(() => {
    const onTheme = (event: Event) => {
      const theme = (event as CustomEvent<string | null>).detail;
      setScreenTheme(theme === 'dark' || theme === 'light' ? theme : null);
    };
    window.addEventListener(THEME_EVENT, onTheme);
    return () => window.removeEventListener(THEME_EVENT, onTheme);
  }, []);

  // 관리자가 사용자를 차단하면 바로 로그아웃(기존: /error/blockingUser 로 이동)
  const onUserBlock = useCallback(() => {
    toast.error(t('사용이 차단된 계정입니다. 관리자에게 문의하세요.'));
    void logout().catch(() => undefined).finally(() => navigate('/login', { replace: true }));
  }, [logout, navigate]);
  useUserRealtime(user?.viewid, { onUserBlock });

  const onLogout = async () => {
    await logout().catch(() => undefined);
    navigate('/login', { replace: true });
  };

  const areaLabel = AREA_LABEL[area];

  return (
    <div className="flex h-full flex-col">
      {/* 상단 바는 늘 사용자 테마(본문 테마와 다를 수 있다). 감싼 요소의 class 로 이 영역만 테마를 바꾼다 */}
      <div className={cn('contents', dark ? 'dark' : 'light')} data-testid="header-theme">
        <header className={cn('relative z-20 flex h-11 shrink-0 items-center gap-2 border-b px-3 text-foreground', dark === screenDark ? 'bg-header backdrop-blur' : 'bg-background')}>
          <Link to={homePath(user)} className="flex items-center gap-2 rounded-md pr-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" aria-label={t('VarSQL 메인')}>
            <span className="grid size-6 place-items-center rounded-md bg-primary text-primary-foreground">
              <Database className="size-3.5" aria-hidden="true" />
            </span>
            <span className="font-semibold tracking-tight">VarSQL</span>
          </Link>
          {/* 화면별 헤더 도구(사용자 메인: 데이터베이스 선택). HEADER_SLOT_ID 로 portal 한다 */}
          <div id={HEADER_SLOT_ID} className="flex min-w-0 items-center" />
          {areaLabel && (
            <>
              <span aria-hidden="true" className="text-muted-foreground/60">/</span>
              <span className="truncate text-sm font-medium text-muted-foreground">{areaLabel}</span>
            </>
          )}
          <div className="ml-auto flex items-center gap-1">
            {canUsePreferences && <NoteAlarm openInNewTab={onUserMain} />}
            {/* 전체 화면 : 사용자 메인(SQL 작업 화면)에서만 */}
            {onUserMain && <FullscreenButton />}
            <UserMenu
              fullname={user?.fullname}
              uid={user?.uid}
              screens={screenLinks(hasAuthority)}
              area={area}
              canUsePreferences={canUsePreferences}
              newTab={onUserMain}
              dark={dark}
              onToggleTheme={() => setDark((value) => !value)}
              onLogout={() => void onLogout()}
            />
          </div>
        </header>
      </div>
      <main className="min-h-0 flex-1">
        <Outlet />
      </main>
    </div>
  );
}
