import { Maximize, Minimize } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';

/**
 * 전체 화면 버튼(상단 바, 알림 옆). 누르면 브라우저 전체 화면으로 바꾸고, 다시 누르면 끝낸다.
 * Esc 등 다른 방법으로 끝내도 버튼 모양이 맞게 바뀐다(fullscreenchange).
 */
export function FullscreenButton() {
  const [on, setOn] = useState(() => document.fullscreenElement != null);

  useEffect(() => {
    const sync = () => setOn(document.fullscreenElement != null);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggle = () => {
    const done = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    void done.catch(() => toast.error(t('전체 화면으로 바꾸지 못했습니다.')));
  };

  const label = on ? t('전체 화면 끝내기') : t('전체 화면');
  return (
    <Button variant="ghost" size="icon" aria-label={label} title={label} aria-pressed={on} onClick={toggle}>
      {on ? <Minimize /> : <Maximize />}
    </Button>
  );
}
