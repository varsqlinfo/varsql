/** 백엔드 컨텍스트 경로(.env 의 VITE_CONTEXT_PATH, 끝 / 제거) */
export function getContextPath(): string {
  return (import.meta.env.VITE_CONTEXT_PATH ?? '').replace(/\/+$/, '');
}

/** /api 밖의 백엔드 경로(/login_check, /logout 등) URL */
export function getContextUrl(path: string): string {
  return `${getContextPath()}${path.startsWith('/') ? path : `/${path}`}`;
}
