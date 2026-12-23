import type { WorkspaceComponentMeta } from '../core/WorkspaceComponent';
import { t } from '@/common/i18n';
import { WorkspaceComponent } from '../core/WorkspaceComponent';
import { GlossaryPanel } from './GlossaryPanel';

/** 용어집 컴포넌트 */
export class GlossaryComponent extends WorkspaceComponent {
  static readonly meta: WorkspaceComponentMeta = { name: 'glossary', title: t('용어집'), legacyKey: 'glossary' };

  render() {
    return <GlossaryPanel panel={this.context.panel} />;
  }
}
