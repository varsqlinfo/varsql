import type { PanelComponentProps } from '@daracl/layout/react';
import type { PageQuery } from '@/common/hooks/usePagedList';
import type { GlossaryRow } from '@/pages/database/workspace/apis/tools';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { WORKSPACE_GRID_STYLE } from '@/common/components/grid/gridSearch';
import { ListGrid } from '@/common/components/grid/ListGrid';
import { t } from '@/common/i18n';
import { searchGlossary } from '@/pages/database/workspace/apis/tools';
import { useWorkspace } from '@/pages/database/workspace/store';

const GLOSSARY_FIELDS = [
  { name: 'word', label: t('용어'), width: 110 },
  { name: 'wordEn', label: t('영문'), width: 120 },
  { name: 'wordAbbr', label: t('약어'), width: 90 },
  { name: 'wordDesc', label: t('설명'), width: 200 },
];

/**
 * 용어 사전(기존 플러그인 glossary). 그리드 toolbar 의 검색과 아래쪽 쪽 번호로 서버에서 조회한다.
 * 더블클릭하면 약어(없으면 영문 / 용어)를 편집기에 넣는다.
 */
export function GlossaryPanel({ panel }: PanelComponentProps) {
  const conuid = useWorkspace((state) => state.conuid);
  const editorInsert = useWorkspace((state) => state.editorInsert);
  const load = useCallback((query: PageQuery) => searchGlossary(conuid, query), [conuid]);
  const insert = (item: GlossaryRow) => {
    if (!editorInsert) {
      toast.info(t('SQL 편집기를 먼저 여세요.'));
      return;
    }
    editorInsert(item.wordAbbr || item.wordEn || item.word || '');
  };

  return (
    <div className="text-xs" style={{ height: panel.height }} data-testid="glossary-grid" title={t('두 번 누르면 약어를 편집기에 넣습니다')}>
      <ListGrid<GlossaryRow>
        label={t('용어')}
        fields={GLOSSARY_FIELDS}
        load={load}
        searchPlaceholder={t('용어 / 영문 / 약어')}
        pageSize={20}
        rowIdField="wordIdx"
        height={Math.max(120, Math.floor(panel.height))}
        gridStyle={WORKSPACE_GRID_STYLE}
        deps={[conuid]}
        onRowDblClick={insert}
      />
    </div>
  );
}
