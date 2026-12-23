import type { PanelHandle } from '@daracl/layout/react';
import type { WorkspaceComponentMeta } from '../core/WorkspaceComponent';
import type { SendContext } from './aiChatStore';
import type { AiChatMessage } from './aiSql';
import { toast } from 'sonner';
import { t } from '@/common/i18n';
import { sqlParamNames } from '@/common/utils/sql';
import { useWorkspace } from '../../store';
import { WorkspaceComponent } from '../core/WorkspaceComponent';
import { useAiEditorBridge } from './aiEditorBridge';
import { AiSqlChatPanel } from './AiSqlChatPanel';

/** 편집기 패널이 없을 때의 편집기 상태(빈 값) */
const noEditorContext = (): SendContext => ({ schema: '', capture: { tab: '', sql: '', selection: null }, selectedTables: [] });

/** 편집기 패널과 이어 AI 대화를 그린다. 편집기 패널이 없으면 대화만 할 수 있다(적용 버튼은 꺼진다) */
function AiSqlPanel({ conuid, panel, onClose }: { conuid: string; panel: PanelHandle; onClose: () => void }) {
  const bridge = useAiEditorBridge(conuid);
  const runSql = useWorkspace((state) => state.runSql);
  const executing = useWorkspace((state) => state.executing);
  /** 답의 SQL 을 DB 에서 실행한다(확인은 패널이 받았다). 결과는 결과 패널에 나온다 */
  const run = (message: AiChatMessage) => {
    const sql = message.sql ?? '';
    if (!sql.trim()) return;
    // 파라미터 값은 편집기의 파라미터 패널에서 넣는다
    if (sqlParamNames(sql).length > 0) {
      toast.warning(t('파라미터가 있는 SQL 입니다. 편집기에 넣고 파라미터 값을 입력해 실행하세요.'));
      return;
    }
    panel.layout.activatePanel('sqlData');
    void runSql(sql);
  };
  return (
    <div style={{ height: panel.height }}>
      <AiSqlChatPanel
        conuid={conuid}
        hasEditor={bridge?.hasEditor ?? false}
        getContext={bridge?.getContext ?? noEditorContext}
        lastError={bridge?.lastError ?? null}
        onReplace={(message) => bridge?.onReplace(message)}
        onInsert={(message) => bridge?.onInsert(message)}
        onSelection={(message) => bridge?.onSelection(message)}
        onCompare={(message) => bridge?.onCompare(message)}
        onRun={run}
        executing={executing}
        onClose={onClose}
      />
    </div>
  );
}

/** AI SQL 도우미 컴포넌트: 말로 SQL 을 만들고 고친다. 처음에는 SQL 편집기 오른쪽에 붙는다 */
export class AiSqlComponent extends WorkspaceComponent {
  static readonly meta: WorkspaceComponentMeta = {
    name: 'ai',
    title: 'AI',
    menuLabel: t('AI SQL 도우미'),
    anchors: [{ targetId: 'sqlEditor', position: 'right' }],
  };

  render() {
    const { conuid, panel } = this.context;
    return <AiSqlPanel conuid={conuid} panel={panel} onClose={() => this.close()} />;
  }
}
