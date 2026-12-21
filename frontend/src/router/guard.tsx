import type { ReactNode } from 'react';
import type { Authority } from '@/common/types/user';
import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router';
import { LoadingView } from '@/common/components/StatusView';
import { afterLoginPath, homePath, useUserStore } from '@/stores/user';

function Loading() {
  return <LoadingView className="min-h-screen" />;
}

/**
 * 로그인 / 권한 확인. 처음 들어오면 서버 세션으로 로그인 사용자를 확인한다(GET /api/auth/me).
 * 권한 검사는 화면 이동용이며, 실제 권한 검사는 서버(SecurityConfigurer, interceptor)가 한다.
 */
export function RequireAuth({ authorities, children }: { authorities?: Authority[]; children: ReactNode }) {
  const location = useLocation();
  const { user, status, loadMe, hasAuthority } = useUserStore();

  useEffect(() => {
    if (status === 'unknown') void loadMe();
  }, [status, loadMe]);

  if (status === 'unknown' || status === 'loading') return <Loading />;
  if (status === 'setup') return <Navigate to="/setup" replace />;

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (authorities && !hasAuthority(...authorities)) {
    // 권한이 없는 화면은 권한별 첫 화면으로 보낸다
    return <Navigate to={homePath(user)} replace />;
  }

  return <>{children}</>;
}

/** 로그인 전 화면(로그인, 가입, 비밀번호 찾기 / 재설정): 로그인 상태면 첫 화면으로 */
export function GuestOnly({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { user, status, loadMe } = useUserStore();

  useEffect(() => {
    if (status === 'unknown') void loadMe();
  }, [status, loadMe]);

  if (status === 'unknown' || status === 'loading') return <Loading />;
  if (status === 'setup') return <Navigate to="/setup" replace />;
  if (status === 'authenticated' && user) return <Navigate to={afterLoginPath(user, location.state)} replace />;
  return <>{children}</>;
}
