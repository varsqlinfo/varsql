import { request, toForm } from '@/http/axios';

/** 로그인 사용자가 쓸 수 있는 DB 접속(GET /api/user/connections) */
export interface ConnectionItem {
  conuid: string;
  type: string;
  name: string;
}

export async function fetchConnections(): Promise<ConnectionItem[]> {
  const result = await request({ url: '/user/connections', method: 'get' });
  return (result.list ?? []) as ConnectionItem[];
}

/** 저장해 둔 DB 탭(GET /api/user/connection-tabs, 기존 conTabInfo). 순서대로, viewYn 은 마지막에 보던 탭 */
export interface ConnectionTab {
  conuid: string;
  name: string;
  prevConuid?: string | null;
  viewYn?: boolean;
}

export async function fetchConnectionTabs(): Promise<ConnectionTab[]> {
  const result = await request({ url: '/user/connection-tabs', method: 'get' });
  return (result.list ?? []) as ConnectionTab[];
}

/** DB 탭 상태 저장(PUT /api/databases/{conuid}/tab, 기존 connTabInfo): add / view / del / moveTab */
export type ConnectionTabMode = 'add' | 'view' | 'del' | 'moveTab';

export async function saveConnectionTab(conuid: string, mode: ConnectionTabMode, extra: { prevConuid?: string; firstConuid?: string } = {}): Promise<void> {
  await request({ url: `/databases/${encodeURIComponent(conuid)}/tab`, method: 'put', data: toForm({ mode, ...extra }) });
}

/**
 * 탭을 옮긴 뒤 서버에 보낼 값(기존 pubTab moveTab).
 * prevConuid: 옮긴 탭 바로 앞 탭(맨 앞이면 ''), firstConuid: 맨 앞으로 옮긴 경우 원래 첫 탭(이제 두 번째)
 */
export function moveTabParams(order: string[], conuid: string): { prevConuid: string; firstConuid: string } {
  const index = order.indexOf(conuid);
  return {
    prevConuid: index > 0 ? order[index - 1] : '',
    firstConuid: index === 0 ? (order[1] ?? '') : order[0],
  };
}

/** 목록에서 from 탭을 to 탭 자리로 옮긴 순서 */
export function reorder<T extends { conuid: string }>(list: T[], from: string, to: string): T[] {
  const fromIndex = list.findIndex((item) => item.conuid === from);
  const toIndex = list.findIndex((item) => item.conuid === to);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return list;
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
