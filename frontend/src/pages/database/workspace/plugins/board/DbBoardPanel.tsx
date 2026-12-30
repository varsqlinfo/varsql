import type { PanelComponentProps } from '@daracl/layout/react';
import { useMemo } from 'react';
import { BoardApi } from '@/common/board/apis';
import { BoardPanel } from '@/common/board/BoardPanel';
import { openDbBoardWindow } from '@/pages/database/board';
import { useWorkspace } from '@/pages/database/workspace/store';

/** DB 게시판(기존 SQL 작업 화면의 게시판). 게시판 코드는 서버가 conuid 로 정한다 */
export function DbBoardPanel({ panel }: PanelComponentProps) {
  const conuid = useWorkspace((state) => state.conuid);
  const draft = useWorkspace((state) => state.boardDraft);
  const setBoardDraft = useWorkspace((state) => state.setBoardDraft);
  const api = useMemo(() => new BoardApi(`/databases/${encodeURIComponent(conuid)}/board/articles`, conuid), [conuid]);
  return (
    <div className="overflow-auto p-2" style={{ height: panel.height }}>
      <BoardPanel api={api} draft={draft} onDraftTaken={() => setBoardDraft(null)} onNewWindow={(articleId) => openDbBoardWindow(conuid, articleId)} />
    </div>
  );
}
