import type { Authority, LoginUser } from '@/common/types/user';
import { create } from 'zustand';
import { changeLanguage } from '@/common/i18n';
import { ApiError } from '@/http/api-result';
import { setAuthErrorHandler } from '@/http/axios';
import * as authApi from '@/pages/login/apis';
import { forgetLoginSuccess, noteAuthError } from '@/pages/login/login-lost';

/** setup: 설치 전(백엔드 AppInitFilter 가 설치 필요를 알림) */
type Status = 'unknown' | 'loading' | 'authenticated' | 'anonymous' | 'setup';

interface UserState {
  user: LoginUser | null;
  status: Status;
  /** 서버 세션으로 로그인 사용자 확인(새로고침 시) */
  loadMe: () => Promise<LoginUser | null>;
  setUser: (user: LoginUser) => void;
  logout: () => Promise<void>;
  /** 서버 세션이 끝났을 때(401/440) 화면 상태만 비운다 */
  clear: () => void;
  hasAuthority: (...authorities: Authority[]) => boolean;
}

export const useUserStore = create<UserState>((set, get) => ({
  user: null,
  status: 'unknown',
  loadMe: async () => {
    set({ status: 'loading' });
    try {
      const user = await authApi.fetchMe();
      // 사용자 설정 언어가 지금 화면 언어와 다르면 그 언어로 다시 읽는다
      if (changeLanguage(user.locale)) return user;
      set({ user, status: 'authenticated' });
      return user;
    } catch (e) {
      // 로그인 직후(언어가 달라 화면을 다시 읽은 경우 포함)인데 로그인 정보가 없으면 로그인 화면에 안내를 보인다
      if (e instanceof ApiError && e.isAuthError) noteAuthError();
      set({ user: null, status: e instanceof ApiError && e.isSetupRequired ? 'setup' : 'anonymous' });
      return null;
    }
  },
  setUser: (user) => set({ user, status: 'authenticated' }),
  logout: async () => {
    forgetLoginSuccess();
    try {
      await authApi.logout();
    } finally {
      set({ user: null, status: 'anonymous' });
    }
  },
  clear: () => set({ user: null, status: 'anonymous' }),
  hasAuthority: (...authorities) => {
    const roles = get().user?.roles ?? [];
    return authorities.some((authority) => roles.includes(authority));
  },
}));

// API 가 인증 오류를 받으면 로그인 화면으로 가도록 상태를 비운다(라우터 guard 가 이동)
setAuthErrorHandler(() => {
  if (useUserStore.getState().status === 'authenticated') {
    noteAuthError();
    useUserStore.getState().clear();
  }
});

/** 로그인 직후 이동할 경로: 로그인 화면으로 오기 전 경로(location.state.from)가 있으면 그곳, 없으면 권한별 첫 화면 */
export function afterLoginPath(user: LoginUser | null, state: unknown): string {
  const from = (state as { from?: string } | null)?.from;
  return user && from && from !== '/login' ? from : homePath(user);
}

/** 권한별 첫 화면 경로(기존 LoginController 의 권한 분기와 같음: GUEST 는 guest, 나머지는 사용자 메인) */
export function homePath(user: LoginUser | null): string {
  if (!user) return '/login';
  return user.topAuthority === 'GUEST' ? '/guest' : '/user';
}
