import type { WorkspaceComponentMeta } from '../core/WorkspaceComponent';
import { t } from '@/common/i18n';
import { WorkspaceComponent } from '../core/WorkspaceComponent';
import { HistoryPanel } from './HistoryPanel';

/** SQL 이력 컴포넌트 */
export class HistoryComponent extends WorkspaceComponent {
  static readonly meta: WorkspaceComponentMeta = { name: 'history', title: t('SQL 이력'), menuLabel: 'History', legacyKey: 'history' };

  render() {
    return <HistoryPanel panel={this.context.panel} />;
  }
}
