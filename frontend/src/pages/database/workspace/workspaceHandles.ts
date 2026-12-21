/**
 * 열린 DB 작업 화면이 메인 화면(DB 탭)에 알려 주는 동작.
 * 메인 화면은 작업 화면 코드(Monaco 등)를 바로 불러오지 않으므로 이 작은 모듈로만 주고받는다.
 */
export interface WorkspaceHandle {
  /** 저장하지 않은 SQL 탭 수 */
  dirtyCount: () => number;
  /** 저장하지 않은 SQL 탭 모두 저장 */
  saveAll: () => Promise<void>;
  /** 실행 중인 SQL 취소(다시 불러오기 전, 기존 databaseReqCancel) */
  cancelRunning: () => Promise<void>;
}

const handles = new Map<string, WorkspaceHandle>();

export function registerWorkspace(conuid: string, handle: WorkspaceHandle): () => void {
  handles.set(conuid, handle);
  return () => {
    if (handles.get(conuid) === handle) handles.delete(conuid);
  };
}

export function workspaceHandle(conuid: string): WorkspaceHandle | undefined {
  return handles.get(conuid);
}

/** DB 탭 닫기 요청(작업 화면 메뉴 파일 > 닫기 → 사용자 메인). detail: conuid */
export const DB_CLOSE_EVENT = 'varsql:db-close';
