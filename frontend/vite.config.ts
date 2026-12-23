/// <reference types="vitest/config" />

import type { Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // 백엔드 컨텍스트 경로(.env 의 VITE_CONTEXT_PATH)
  const contextPath = (env.VITE_CONTEXT_PATH ?? '/varsql').replace(/\/+$/, '');
  const target = env.VITE_PROXY_TARGET || 'http://localhost:12345';
  // 경로마다 새 객체를 넘긴다
  const backendProxy = () => ({ target, changeOrigin: true, ws: false });
  // VARSQL 정보(기존 aboutVarsqlDialog)의 버전: 백엔드 버전 카탈로그(libs.versions.toml 의 varsql)와 같게
  const appVersion = env.VARSQL_BASE_VERSION || readAppVersion();

  return {
    base: env.VITE_PUBLIC_PATH,
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
    },
    resolve: {
      alias: {
        '@': resolve(import.meta.dirname, 'src'),
      },
      // @daracl/grid-react 와 이 프로젝트가 같은 그리드 코어를 쓰게 한다
      dedupe: ['react', 'react-dom', '@daracl/grid'],
    },
    server: {
      port: 5334,
      strictPort: false,
      // 정적 자원 base({컨텍스트 경로}/app)는 vite 가 서빙하고, 백엔드 경로만 정확히 지정해서 프록시한다
      proxy: {
        ...Object.fromEntries(BACKEND_PATHS.map((path) => [`${contextPath}${path}`, backendProxy()])),
        // 실시간 알림(STOMP over WebSocket, 백엔드 WebSocketBrokerConfig)
        [`${contextPath}/ws`]: { ...backendProxy(), ws: true },
      },
    },
    build: {
      chunkSizeWarningLimit: 4096,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/monaco-editor')) return 'monaco';
            if (id.includes('node_modules/@daracl')) return 'daracl';
            // hugerte 는 한 청크로 묶지 않는다. 본체와 플러그인이 한 청크에 있으면 플러그인(전역 hugerte 를 쓴다)이 먼저 실행되어
            // 빌드한 화면에서 'hugerte is not defined' 가 난다. LazyRichEditor 가 본체 → 플러그인 순서로 따로 읽는다
            if (/node_modules\/(echarts|zrender)\//.test(id)) return 'echarts';
            if (/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id)) return 'react';
            return undefined;
          },
        },
      },
    },
    plugins: [react(), tailwindcss(), screenRedirect(contextPath, env.VITE_PUBLIC_PATH)],
    test: {
      include: ['tests/**/*.test.{ts,tsx}'],
      environment: 'happy-dom',
      setupFiles: ['tests/setup.tsx'],
    },
  };
});

/** 백엔드로 프록시하는 경로(컨텍스트 경로 기준) */
const BACKEND_PATHS = ['/api', '/login_check', '/logout', '/i18nMessage', '/invalidLogin'];

/** 백엔드의 예전 화면 주소 → React 화면 주소(LoginController) */
const SCREEN_ALIAS: Record<string, string> = { '/login': '/login', '/lostPassword': '/lost-password', '/resetPassword': '/reset-password' };

/**
 * 개발 서버에서도 백엔드처럼 컨텍스트 경로의 화면 주소를 React 화면으로 보낸다.
 * 예: /varsql/ → /varsql/app/, /varsql/login → /varsql/app/login, /varsql/user → /varsql/app/user
 * (보내지 않으면 vite 가 "public base URL" 안내 화면을 보여 준다)
 */
function screenRedirect(contextPath: string, publicPath: string | undefined): Plugin {
  const base = (publicPath ?? '/').replace(/\/+$/, '');
  return {
    name: 'varsql-screen-redirect',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const [path, query] = (req.url ?? '').split('?');
        const inContext = path === contextPath || path.startsWith(`${contextPath}/`);
        if (req.method !== 'GET' || !inContext || !base.startsWith(contextPath) || path === base || path.startsWith(`${base}/`)) return next();

        const rest = path.slice(contextPath.length).replace(/\/+$/, '');
        // 백엔드 경로(프록시)와 파일 요청은 그대로 둔다
        if (rest.startsWith('/ws') || BACKEND_PATHS.some((item) => rest === item || rest.startsWith(`${item}/`)) || /\.[^/]+$/.test(rest)) return next();

        res.statusCode = 302;
        res.setHeader('Location', `${base}${SCREEN_ALIAS[rest] ?? rest}${rest ? '' : '/'}${query ? `?${query}` : ''}`);
        res.end();
      });
    },
  };
}

/** backend/gradle/libs.versions.toml 의 varsql 버전. 파일이 없으면 빈 값 */
function readAppVersion(): string {
  try {
    const toml = readFileSync(resolve(import.meta.dirname, '../backend/gradle/libs.versions.toml'), 'utf8');
    return /^varsql\s*=\s*"([^"]+)"/m.exec(toml)?.[1] ?? '';
  } catch {
    return '';
  }
}
