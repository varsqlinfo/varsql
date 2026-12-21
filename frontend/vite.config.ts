/// <reference types="vitest/config" />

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
        [`${contextPath}/api`]: backendProxy(),
        [`${contextPath}/login_check`]: backendProxy(),
        [`${contextPath}/logout`]: backendProxy(),
        [`${contextPath}/i18nMessage`]: backendProxy(),
        [`${contextPath}/invalidLogin`]: backendProxy(),
        // 백엔드 정적 도움말(코드 생성 템플릿 도움말 등)
        [`${contextPath}/webstatic`]: backendProxy(),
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
            if (/node_modules\/(hugerte|@hugerte)\//.test(id)) return 'hugerte';
            if (/node_modules\/(echarts|zrender)\//.test(id)) return 'echarts';
            if (/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id)) return 'react';
            return undefined;
          },
        },
      },
    },
    plugins: [react(), tailwindcss()],
    test: {
      include: ['tests/**/*.test.{ts,tsx}'],
      environment: 'happy-dom',
      setupFiles: ['tests/setup.tsx'],
    },
  };
});

/** backend/gradle/libs.versions.toml 의 varsql 버전. 파일이 없으면 빈 값 */
function readAppVersion(): string {
  try {
    const toml = readFileSync(resolve(import.meta.dirname, '../backend/gradle/libs.versions.toml'), 'utf8');
    return /^varsql\s*=\s*"([^"]+)"/m.exec(toml)?.[1] ?? '';
  } catch {
    return '';
  }
}
