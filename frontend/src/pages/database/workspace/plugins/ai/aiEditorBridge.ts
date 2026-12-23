import type { AiSqlExecuteError, SendContext } from './aiChatStore';
import type { AiChatMessage } from './aiSql';
import { useSyncExternalStore } from 'react';

/**
 * AI 컴포넌트와 SQL 편집기 패널을 잇는 다리.
 * AI 컴포넌트는 편집기와 다른 패널이라(끌어서 어디든 둘 수 있다) 편집기 상태와 적용 동작을 이 모듈로 주고받는다.
 * 편집기 패널이 접속 DB 마다 올려 두고, 패널이 사라지면 내린다.
 */
export interface AiEditorBridge {
  /** 열린 SQL 파일이 있는지 */
  hasEditor: boolean;
  /** 가장 최근 SQL 실행 오류 */
  lastError: AiSqlExecuteError | null;
  /** 지금 편집기 상태(요청할 때 잡는다) */
  getContext: () => SendContext;
  onReplace: (message: AiChatMessage) => void;
  onInsert: (message: AiChatMessage) => void;
  onSelection: (message: AiChatMessage) => void;
  onCompare: (message: AiChatMessage) => void;
}

const bridges = new Map<string, AiEditorBridge>();
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((listener) => listener());

/** 편집기 패널이 올린다. 돌려주는 함수로 내린다(그 사이 다른 값이 올라와 있으면 그대로 둔다) */
export function setAiEditorBridge(conuid: string, bridge: AiEditorBridge): () => void {
  bridges.set(conuid, bridge);
  emit();
  return () => {
    if (bridges.get(conuid) !== bridge) return;
    bridges.delete(conuid);
    emit();
  };
}

export function aiEditorBridge(conuid: string): AiEditorBridge | null {
  return bridges.get(conuid) ?? null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 편집기 패널이 올린 값. 편집기 패널이 없으면 null */
export function useAiEditorBridge(conuid: string): AiEditorBridge | null {
  return useSyncExternalStore(subscribe, () => aiEditorBridge(conuid), () => null);
}
