import type { CodeTemplateScope, ManagedDatabase } from '../apis';
import type { TemplateResult } from '@/common/utils/template';
import { CircleHelp } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { PageHeader } from '@/common/components/layout/SideMenuLayout';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { isLegacyTemplate, LEGACY_TEMPLATE_MESSAGE } from '@/common/utils/template';
import { FormAlert } from '@/layouts/AuthLayout';
import { CodeTemplateEditor } from '@/pages/database/workspace/tools/CodeTemplateEditor';
import { SAMPLE_TABLE_INFO } from '@/pages/database/workspace/tools/contextMenuSettings';
import { TemplateHelpDialog } from '@/pages/database/workspace/tools/TemplateHelpDialog';
import { fetchCodeTemplates, fetchDatabaseOptions, renderCodeTemplate, saveCodeTemplates } from '../apis';

/** 예제 테이블로 템플릿 실행(서버, JEXL). 예전 Handlebars 템플릿은 실행하지 않는다 */
async function preview(main: string): Promise<TemplateResult> {
  if (isLegacyTemplate(main)) return { ok: false, error: LEGACY_TEMPLATE_MESSAGE };
  try {
    return { ok: true, value: await renderCodeTemplate(main, SAMPLE_TABLE_INFO) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * 코드 생성 템플릿 관리. SQL 작업 화면의 객체 / 메타 정보 메뉴 "사용자 템플릿" 에 나오는 템플릿을 범위별로 정한다.
 * 공통 : 모든 사용자, DB 별 : 그 DB 의 화면에서만. 사용자는 설정에서 자기 템플릿(개인)을 더할 수 있다.
 */
export default function CodeTemplatesPage() {
  const [scope, setScope] = useState<CodeTemplateScope>('SYSTEM');
  const [databases, setDatabases] = useState<ManagedDatabase[]>([]);
  const [vconnid, setVconnid] = useState('');
  const [usingDefault, setUsingDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const dirtyRef = useRef(false);

  useEffect(() => {
    let alive = true;
    fetchDatabaseOptions()
      .then((list) => {
        if (!alive) return;
        setDatabases(list);
        setVconnid((current) => current || list[0]?.vconnid || '');
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  /** 적용하지 않은 변경이 있으면 물어보고 대상을 바꾼다 */
  const change = async (next: () => void) => {
    if (dirtyRef.current && !await confirmDialog({ title: t('대상 바꾸기'), message: t('적용하지 않은 변경이 있습니다. 버리고 바꿀까요?'), confirmLabel: t('바꾸기'), destructive: true })) return;
    dirtyRef.current = false;
    next();
  };

  const target = scope === 'DB' ? vconnid : undefined;
  const load = useCallback(async () => {
    const result = await fetchCodeTemplates(scope, target);
    setUsingDefault(result.usingDefault);
    return result.value;
  }, [scope, target]);
  const save = useCallback(async (value: string) => {
    await saveCodeTemplates(scope, target, value);
    // 공통을 비우면 기본 템플릿으로 돌아간다
    setUsingDefault(scope === 'SYSTEM' && (value.trim() === '' || value.trim() === '[]'));
  }, [scope, target]);
  const onDirtyChange = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  const scopeButton = (value: CodeTemplateScope, label: string) => (
    <Button size="sm" variant={scope === value ? 'default' : 'outline'} aria-pressed={scope === value} onClick={() => void change(() => setScope(value))}>
      {label}
    </Button>
  );

  return (
    <div className="flex h-full min-h-[36rem] flex-col">
      <PageHeader
        title={t('코드 생성 템플릿')}
        description={t('객체 메뉴의 사용자 템플릿을 정합니다. 공통은 모든 사용자에게, DB 별은 그 DB 의 화면에서만 보입니다. 같은 이름의 메뉴는 공통 → DB → 개인 순으로 뒤의 것이 대신 나옵니다.')}
        actions={(
          <Button size="sm" variant="outline" onClick={() => setHelpOpen(true)}>
            <CircleHelp />
            {t('도움말')}
          </Button>
        )}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label={t('범위')}>
        <span className="text-sm font-medium">{t('범위')}</span>
        {scopeButton('SYSTEM', t('공통'))}
        {scopeButton('DB', t('DB 별'))}
        {scope === 'DB' && (
          <select
            className="h-8 rounded-md border bg-background px-2 text-sm"
            aria-label={t('DB 선택')}
            value={vconnid}
            onChange={(e) => {
              const next = e.target.value;
              void change(() => setVconnid(next));
            }}
          >
            {databases.map((db) => <option key={db.vconnid} value={db.vconnid}>{db.vname}</option>)}
          </select>
        )}
      </div>
      {error && <FormAlert type="error">{error}</FormAlert>}
      {scope === 'DB' && !vconnid
        ? <p className="p-4 text-sm text-muted-foreground">{t('관리하는 DB 가 없습니다.')}</p>
        : (
            <CodeTemplateEditor
              key={`${scope}:${target ?? ''}`}
              sourceKey={`${scope}:${target ?? ''}`}
              load={load}
              save={save}
              preview={preview}
              onDirtyChange={onDirtyChange}
              resetMessage={scope === 'SYSTEM'
                ? t('공통 템플릿을 기본 템플릿으로 되돌릴까요? 지금 공통 템플릿은 지워집니다.')
                : t('이 DB 의 템플릿을 모두 지울까요?')}
              resetDone={scope === 'SYSTEM' ? t('기본 템플릿으로 되돌렸습니다.') : t('이 DB 의 템플릿을 지웠습니다.')}
              emptyText={scope === 'DB' ? t('이 DB 의 템플릿이 없습니다. "메뉴 추가" 로 만드세요.') : undefined}
              notice={scope === 'SYSTEM' && usingDefault
                ? <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">{t('저장한 공통 템플릿이 없어 기본 템플릿을 보여 줍니다. 고쳐서 적용하면 공통 템플릿으로 저장됩니다.')}</p>
                : undefined}
            />
          )}
      <TemplateHelpDialog open={helpOpen} topic="code" onClose={() => setHelpOpen(false)} />
    </div>
  );
}
