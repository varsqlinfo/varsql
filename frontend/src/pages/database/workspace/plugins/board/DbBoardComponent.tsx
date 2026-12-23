import type { WorkspaceComponentMeta } from '../core/WorkspaceComponent';
import { t } from '@/common/i18n';
import { WorkspaceComponent } from '../core/WorkspaceComponent';
import { DbBoardPanel } from './DbBoardPanel';

/** 게시판 컴포넌트(기존 화면에서는 오른쪽 위 버튼으로 열던 별도 영역) */
export class DbBoardComponent extends WorkspaceComponent {
  static readonly meta: WorkspaceComponentMeta = { name: 'board', title: t('게시판') };

  render() {
    return <DbBoardPanel panel={this.context.panel} />;
  }
}
