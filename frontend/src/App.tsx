import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { ConfirmHost } from '@/common/components/ConfirmDialog';
import { applyComponentMessages } from '@/common/i18n/componentMessages';
import { router } from '@/router';

// 그리드 기본 문구를 화면 언어로(언어 사전은 main.tsx 가 먼저 읽는다)
applyComponentMessages();

export default function App() {
  return (
    <>
      <RouterProvider router={router} />
      {/* 서버 오류 문구(nl/messages)는 줄바꿈이 있어 그대로 보여 준다 */}
      <Toaster position="top-right" richColors closeButton toastOptions={{ classNames: { title: 'whitespace-pre-line', description: 'whitespace-pre-line' } }} />
      <ConfirmHost />
    </>
  );
}
