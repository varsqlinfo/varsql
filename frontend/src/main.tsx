import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadLanguage } from '@/common/i18n';
import '@/assets/styles/index.css';

// 언어 사전을 먼저 읽고 화면 모듈을 불러온다(모듈 안의 고정 문구도 그 언어로 만들어지게)
async function start() {
  await loadLanguage();
  const { default: App } = await import('./App');
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
