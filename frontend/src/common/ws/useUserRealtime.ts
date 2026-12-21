import { useEffect } from 'react';
import { toast } from 'sonner';
import { t } from '@/common/i18n';
import { useNoteAlarm } from '@/common/notes/store';
import { socketUrl, StompClient } from './stomp';

/* 로그인 사용자 실시간 알림(기존 header.jsp 의 userConnect). 백엔드 WebSocketServiceImpl.sendUserMessage */

/** 서버 알림 종류(MessageType). 그 밖(NOTE, BATCH 등)은 새 쪽지 */
export interface UserMessage {
  type?: string;
  message?: string;
  item?: Record<string, string> | null;
}

/** DB 사용이 막혔을 때 보내는 화면 이벤트(detail: conuid) */
export const DB_BLOCK_EVENT = 'varsql:db-block';

/** 메시지 본문(JSON, 서버가 문자열로 한 번 더 감쌀 수 있다) */
export function parseUserMessage(body: string): UserMessage | null {
  try {
    let value: unknown = JSON.parse(body);
    if (typeof value === 'string') value = JSON.parse(value);
    return value && typeof value === 'object' ? value as UserMessage : null;
  } catch {
    return null;
  }
}

interface RealtimeHandlers {
  /** 사용자 차단(로그아웃) */
  onUserBlock: () => void;
}

/** 로그인 사용자(viewid)의 알림을 구독한다. viewid 가 없으면 연결하지 않는다 */
export function useUserRealtime(viewid: string | undefined, handlers: RealtimeHandlers) {
  const { onUserBlock } = handlers;

  useEffect(() => {
    if (!viewid) return undefined;
    const client = new StompClient({ url: socketUrl('/ws/topic') });
    const unsubscribe = client.subscribe(`/user/topic/${viewid}`, (frame) => {
      const message = parseUserMessage(frame.body);
      if (!message) return;
      if (message.type === 'USER_BLOCK') {
        onUserBlock();
      } else if (message.type === 'USER_DB_BLOCK') {
        const conuid = message.item?.vconuid;
        if (conuid) window.dispatchEvent(new CustomEvent<string>(DB_BLOCK_EVENT, { detail: conuid }));
      } else {
        useNoteAlarm.getState().notifyArrived();
        useNoteAlarm.getState().refresh().catch(() => undefined);
        toast.info(t('새 쪽지가 도착했습니다.'));
      }
    });
    client.activate();
    return () => {
      unsubscribe();
      client.deactivate();
    };
  }, [viewid, onUserBlock]);
}
