import type { InheritedTemplateGroup } from '../apis/tools';
import { ChevronDown, ChevronRight, CircleHelp } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { fetchUserCodeTemplates, saveUserCodeTemplates } from '../apis/tools';
import { CodeTemplateEditor } from './CodeTemplateEditor';
import { previewTemplate } from './contextMenuSettings';
import { EditorSettingsSection } from './EditorSettingsSection';
import { FormatSettingsSection } from './FormatSettingsSection';
import { ShortcutSettingsSection } from './ShortcutSettingsSection';
import { TemplateHelpDialog } from './TemplateHelpDialog';

type Section = 'codeTemplate' | 'editor' | 'sqlFormat' | 'shortcut';

type SectionItem = { key: Section; label: string; desc: string };
type SectionGroup = { group: string; label: string; items: SectionItem[] };

// 왼쪽 메뉴. group 이 있는 항목은 하위 메뉴를 묶고 열고 닫을 수 있다
const MENUS: (SectionItem | SectionGroup)[] = [
  { key: 'codeTemplate', label: t('코드 생성 설정'), desc: t('DB 테이블의 컬럼 정보로 코드를 만드는 내 템플릿을 작성합니다. 객체 / 메타 정보 메뉴의 사용자 템플릿에 공통 / DB 템플릿과 함께 나옵니다.') },
  {
    group: 'editor',
    label: t('Editor 설정'),
    items: [
      { key: 'editor', label: t('기본 설정'), desc: t('SQL 편집기의 글꼴, 탭, 화면 표시를 정합니다. 이 DB 의 내 설정으로 저장됩니다.') },
      { key: 'shortcut', label: t('단축키 설정'), desc: t('SQL 편집기의 실행, 포맷, 저장 등의 단축키를 정합니다. 이 DB 의 내 설정으로 저장됩니다.') },
    ],
  },
  { key: 'sqlFormat', label: t('SQL 포맷 설정'), desc: t('SQL 편집기에서 SQL 포맷을 실행했을 때의 모양을 정합니다. 이 DB 의 내 설정으로 저장됩니다.') },
];

const SECTIONS: SectionItem[] = MENUS.flatMap((menu) => ('group' in menu ? menu.items : [menu]));

/** 이 DB 의 사용자 설정(기존 database/preferences 화면: 왼쪽 메뉴 + 설정 내용). 도구 > 설정 */
export function DbPreferencesDialog({ conuid, open, onClose }: { conuid: string; open: boolean; onClose: () => void }) {
  const [section, setSection] = useState<Section>('codeTemplate');
  const [helpOpen, setHelpOpen] = useState(false);
  // 닫아 둔 메뉴 묶음(처음에는 모두 닫혀 있다)
  const [closedGroups, setClosedGroups] = useState<string[]>(() => MENUS.flatMap((menu) => ('group' in menu ? [menu.group] : [])));
  // 저장하지 않은 변경이 있는 화면(닫거나 메뉴를 바꿀 때 묻는다)
  const dirtyRef = useRef(false);
  const setDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  const leave = async (): Promise<boolean> => {
    if (!dirtyRef.current) return true;
    const ok = await confirmDialog({ title: t('저장하지 않은 변경'), message: t('적용하지 않은 변경 내용이 있습니다. 버리고 나갈까요?'), confirmLabel: t('버리기'), destructive: true });
    if (ok) dirtyRef.current = false;
    return ok;
  };

  const current = SECTIONS.find((item) => item.key === section)!;
  const menuButton = (item: SectionItem) => (
    <button
      type="button"
      aria-current={section === item.key ? 'page' : undefined}
      className={cn('w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent', section === item.key && 'bg-accent font-medium')}
      onClick={() => {
        if (section === item.key) return;
        void leave().then((ok) => ok && setSection(item.key));
      }}
    >
      {item.label}
    </button>
  );
  return (
    <Dialog
      open={open}
      title={t('설정')}
      onClose={() => void leave().then((ok) => ok && onClose())}
      className="h-[85vh] max-w-6xl"
    >
      <div className="flex h-full min-h-[32rem] gap-3">
        <nav aria-label={t('설정 메뉴')} className="w-44 shrink-0 border-r pr-3">
          <ul className="flex flex-col gap-1">
            {MENUS.map((menu) => {
              if (!('group' in menu)) return <li key={menu.key}>{menuButton(menu)}</li>;
              const expanded = !closedGroups.includes(menu.group);
              const hasCurrent = menu.items.some((item) => item.key === section);
              return (
                <li key={menu.group}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    className={cn('flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent', !expanded && hasCurrent && 'bg-accent font-medium')}
                    onClick={() => setClosedGroups((prev) => (expanded ? [...prev, menu.group] : prev.filter((group) => group !== menu.group)))}
                  >
                    <span className="flex-1">{menu.label}</span>
                    {expanded ? <ChevronDown className="size-4 text-muted-foreground" /> : <ChevronRight className="size-4 text-muted-foreground" />}
                  </button>
                  {expanded && (
                    <ul className="ml-2 mt-1 flex flex-col gap-1 border-l pl-2" aria-label={menu.label}>
                      {menu.items.map((item) => <li key={item.key}>{menuButton(item)}</li>)}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
        <section aria-label={current.label} className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-start gap-2">
            <p className="flex-1 text-sm text-muted-foreground">{current.desc}</p>
            {section === 'codeTemplate' && (
              <Button size="sm" variant="outline" onClick={() => setHelpOpen(true)}>
                <CircleHelp />
                {t('도움말')}
              </Button>
            )}
          </div>
          {section === 'codeTemplate' && <CodeTemplateSettings conuid={conuid} onDirtyChange={setDirty} />}
          {section === 'editor' && <EditorSettingsSection conuid={conuid} onDirtyChange={setDirty} />}
          {section === 'shortcut' && <ShortcutSettingsSection conuid={conuid} onDirtyChange={setDirty} />}
          {section === 'sqlFormat' && <FormatSettingsSection conuid={conuid} onDirtyChange={setDirty} />}
        </section>
      </div>
      <TemplateHelpDialog open={helpOpen} topic="code" onClose={() => setHelpOpen(false)} />
    </Dialog>
  );
}

/** 범위 이름 */
const SCOPE_LABEL: Record<string, string> = { SYSTEM: t('공통'), DB: 'DB' };

/**
 * 코드 생성 설정 : 내 템플릿(개인 범위)만 고친다.
 * 공통 / DB 템플릿은 매니저가 정하고, 여기서 같은 이름의 메뉴를 만들면 내 것이 대신 나온다.
 */
function CodeTemplateSettings({ conuid, onDirtyChange }: { conuid: string; onDirtyChange: (dirty: boolean) => void }) {
  const [inherited, setInherited] = useState<InheritedTemplateGroup[]>([]);
  const load = useCallback(async () => {
    const result = await fetchUserCodeTemplates(conuid);
    setInherited(result.inherited);
    return result.value;
  }, [conuid]);
  const save = useCallback((value: string) => saveUserCodeTemplates(conuid, value), [conuid]);
  const preview = useCallback((main: string) => previewTemplate(conuid, main), [conuid]);

  return (
    <CodeTemplateEditor
      sourceKey={conuid}
      load={load}
      save={save}
      preview={preview}
      onDirtyChange={onDirtyChange}
      resetMessage={t('내 템플릿을 모두 지울까요? 공통 / DB 템플릿만 남습니다.')}
      resetDone={t('내 템플릿을 지웠습니다.')}
      emptyText={t('내 템플릿이 없습니다. "메뉴 추가" 로 만드세요.')}
      notice={(
        <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground" data-testid="inherited-templates">
          <p>{t('여기서는 내 템플릿만 고칩니다. 아래 공통 / DB 메뉴는 매니저가 정한 것으로 객체 메뉴에 함께 나옵니다. 같은 이름의 메뉴를 만들면 내 것이 대신 나옵니다.')}</p>
          {inherited.length > 0 && (
            <ul className="mt-1 flex flex-wrap gap-1" aria-label={t('물려받는 메뉴')}>
              {inherited.map((item) => (
                <li key={item.name} className="rounded border bg-background px-1.5 py-0.5">
                  <span className="mr-1 font-medium text-foreground">{item.name}</span>
                  {t('{0} · 하위 메뉴 {1}개', SCOPE_LABEL[item.scope] ?? item.scope, item.templateCount)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    />
  );
}
