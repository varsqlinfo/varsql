/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
import type { PrefKey } from '../apis/tools';
import type { TemplateGroup, TemplateItem } from './contextMenuSettings';
import type { TemplateResult } from '@/common/utils/template';
import { ArrowDown, ArrowUp, CircleHelp, Download, FolderPlus, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { LoadingView } from '@/common/components/StatusView';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Input } from '@/common/components/ui/input';
import { Select } from '@/common/components/ui/select';
import { Textarea } from '@/common/components/ui/textarea';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { LEGACY_TEMPLATE_MESSAGE } from '@/common/utils/template';
import { saveBlob } from '@/http/download';
import { FormAlert } from '@/layouts/AuthLayout';
import { fetchPreference, savePreference } from '../apis/tools';
import {
  hasLegacyTemplate,
  moveItem,
  newGroup,
  newTemplate,
  parseContextMenuSettings,
  previewTemplate,
  toContextMenuValue,
  validateContextMenu,
} from './contextMenuSettings';
import { TemplateHelpDialog } from './TemplateHelpDialog';

const CONTEXT_MENU_KEY: PrefKey = 'main.contextmenu.serviceobject';

type Section = 'codeTemplate' | 'advanced';

const SECTIONS: { key: Section; label: string; desc: string }[] = [
  { key: 'codeTemplate', label: t('코드 생성 설정'), desc: t('DB 테이블의 컬럼 정보로 코드를 만드는 템플릿을 작성합니다. 객체 / 메타 정보 메뉴의 사용자 템플릿에 나옵니다.') },
  { key: 'advanced', label: t('고급 설정(JSON)'), desc: t('그 밖의 저장된 설정 값을 JSON 으로 직접 봅니다.') },
];

/** 이 DB 의 사용자 설정(기존 database/preferences 화면: 왼쪽 메뉴 + 설정 내용) */
export function DbPreferencesDialog({ conuid, open, onClose }: { conuid: string; open: boolean; onClose: () => void }) {
  const [section, setSection] = useState<Section>('codeTemplate');
  const [helpOpen, setHelpOpen] = useState(false);
  // 저장하지 않은 변경이 있는 화면(닫거나 메뉴를 바꿀 때 묻는다)
  const dirtyRef = useRef(false);

  const leave = async (): Promise<boolean> => {
    if (!dirtyRef.current) return true;
    const ok = await confirmDialog({ title: t('저장하지 않은 변경'), message: t('적용하지 않은 변경 내용이 있습니다. 버리고 나갈까요?'), confirmLabel: t('버리기'), destructive: true });
    if (ok) dirtyRef.current = false;
    return ok;
  };

  const current = SECTIONS.find((item) => item.key === section)!;
  return (
    <Dialog
      open={open}
      title={t('DB 설정')}
      onClose={() => void leave().then((ok) => ok && onClose())}
      className="h-[85vh] max-w-6xl"
    >
      <div className="flex h-full min-h-[32rem] gap-3">
        <nav aria-label={t('설정 메뉴')} className="w-44 shrink-0 border-r pr-3">
          <ul className="flex flex-col gap-1">
            {SECTIONS.map((item) => (
              <li key={item.key}>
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
              </li>
            ))}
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
          {section === 'codeTemplate'
            ? <CodeTemplateSettings conuid={conuid} onDirtyChange={(dirty) => { dirtyRef.current = dirty; }} />
            : <AdvancedSettings conuid={conuid} />}
        </section>
      </div>
      <TemplateHelpDialog open={helpOpen} topic="code" onClose={() => setHelpOpen(false)} />
    </Dialog>
  );
}

type Selection = { groupId: string; templateId?: string } | null;

/** 코드 생성 설정(기존 contextMenuSetting.jsp): 메뉴 / 하위 메뉴 트리, 템플릿 편집, 예제 테이블로 결과 확인 */
function CodeTemplateSettings({ conuid, onDirtyChange }: { conuid: string; onDirtyChange: (dirty: boolean) => void }) {
  const [groups, setGroups] = useState<TemplateGroup[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirtyState] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const setDirty = (value: boolean) => {
    setDirtyState(value);
    onDirtyChange(value);
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const parsed = parseContextMenuSettings(await fetchPreference(conuid, CONTEXT_MENU_KEY));
      if (parsed.ok) {
        setGroups(parsed.groups);
        const first = parsed.groups[0];
        setSelection(first ? { groupId: first.id, templateId: first.templateInfos[0]?.id } : null);
      } else {
        // 기존 화면과 같이: 저장 값이 깨졌으면 기본값 복구를 안내한다
        setGroups([]);
        setSelection(null);
        setError(t('저장된 설정을 읽을 수 없습니다({0}). "기본값으로" 를 눌러 복구하세요.', parsed.error));
      }
      setDirty(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // conuid 가 바뀔 때만 다시 읽는다
  }, [conuid]);

  const update = (next: TemplateGroup[]) => {
    setGroups(next);
    setDirty(true);
  };

  const group = groups.find((item) => item.id === selection?.groupId) ?? null;
  const template = group?.templateInfos.find((item) => item.id === selection?.templateId) ?? null;

  const updateGroup = (groupId: string, patch: Partial<TemplateGroup>) =>
    update(groups.map((item) => (item.id === groupId ? { ...item, ...patch } : item)));

  const updateTemplate = (groupId: string, templateId: string, patch: Partial<TemplateItem>) =>
    update(groups.map((item) => (item.id === groupId
      ? { ...item, templateInfos: item.templateInfos.map((tpl) => (tpl.id === templateId ? { ...tpl, ...patch } : tpl)) }
      : item)));

  const addGroup = () => {
    const created = newGroup(t('새 메뉴'));
    update([...groups, created]);
    setSelection({ groupId: created.id });
  };

  const addTemplate = (groupId: string) => {
    const created = newTemplate();
    update(groups.map((item) => (item.id === groupId ? { ...item, templateInfos: [...item.templateInfos, created] } : item)));
    setSelection({ groupId, templateId: created.id });
  };

  const removeGroup = async (target: TemplateGroup) => {
    if (!await confirmDialog({ title: t('메뉴 삭제'), message: t('"{0}" 메뉴와 하위 메뉴 {1}개를 지울까요? 적용해야 저장됩니다.', target.name || t('이름 없음'), target.templateInfos.length), confirmLabel: t('삭제'), destructive: true })) return;
    update(groups.filter((item) => item.id !== target.id));
    if (selection?.groupId === target.id) setSelection(null);
  };

  const removeTemplate = async (target: TemplateGroup, item: TemplateItem) => {
    if (!await confirmDialog({ title: t('하위 메뉴 삭제'), message: t('"{0}" 하위 메뉴를 지울까요? 적용해야 저장됩니다.', item.name || t('이름 없음')), confirmLabel: t('삭제'), destructive: true })) return;
    update(groups.map((g) => (g.id === target.id ? { ...g, templateInfos: g.templateInfos.filter((tpl) => tpl.id !== item.id) } : g)));
    if (selection?.templateId === item.id) setSelection({ groupId: target.id });
  };

  const moveGroup = (index: number, offset: number) => update(moveItem(groups, index, offset));
  const moveTemplate = (target: TemplateGroup, index: number, offset: number) =>
    updateGroup(target.id, { templateInfos: moveItem(target.templateInfos, index, offset) });

  /** 저장 전 확인(템플릿은 서버에서 예제 테이블로 실행). 오류가 있으면 그 항목을 고르고 알린다 */
  const checked = async (): Promise<boolean> => {
    setBusy(true);
    try {
      const invalid = await validateContextMenu(groups, (main) => previewTemplate(conuid, main));
      if (!invalid) return true;
      setSelection({ groupId: invalid.groupId, templateId: invalid.templateId });
      setError(invalid.message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!await checked()) return;
    if (!await confirmDialog({ title: t('설정 적용'), message: t('코드 생성 설정을 저장할까요? 객체 메뉴를 다시 열면 바로 반영됩니다.'), confirmLabel: t('적용') })) return;
    setBusy(true);
    try {
      await savePreference(conuid, CONTEXT_MENU_KEY, JSON.stringify(toContextMenuValue(groups)));
      setError(null);
      setDirty(false);
      toast.success(t('코드 생성 설정을 저장했습니다.'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const restoreDefault = async () => {
    if (!await confirmDialog({ title: t('기본값으로'), message: t('코드 생성 설정을 기본 템플릿으로 되돌릴까요? 지금 설정은 지워집니다.'), confirmLabel: t('되돌리기'), destructive: true })) return;
    setBusy(true);
    try {
      await savePreference(conuid, CONTEXT_MENU_KEY, '');
      await load();
      toast.success(t('기본 템플릿으로 되돌렸습니다.'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const exportFile = async () => {
    if (!await checked()) return;
    const text = JSON.stringify(toContextMenuValue(groups), null, 2);
    saveBlob(new Blob([text], { type: 'application/json;charset=utf-8' }), 'contextmenu-template.json');
  };

  const importFile = async (file: File) => {
    const parsed = parseContextMenuSettings(await file.text());
    if (!parsed.ok) {
      setError(t('가져올 수 없는 파일입니다({0}).', parsed.error));
      return;
    }
    if (!await confirmDialog({ title: t('가져오기'), message: t('메뉴 {0}개로 지금 목록을 바꿀까요? 적용해야 저장됩니다.', parsed.groups.length), confirmLabel: t('바꾸기') })) return;
    update(parsed.groups);
    const first = parsed.groups[0];
    setSelection(first ? { groupId: first.id, templateId: first.templateInfos[0]?.id } : null);
    setError(null);
  };

  if (loading) return <LoadingView label={t('설정을 불러오는 중…')} />;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {error && <FormAlert type="error">{error}</FormAlert>}
      {hasLegacyTemplate(groups) && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          <span className="flex-1">{LEGACY_TEMPLATE_MESSAGE}</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void restoreDefault()}>{t('기본값으로')}</Button>
        </div>
      )}
      <div className="flex min-h-0 flex-1 gap-3">
        {/* 메뉴 트리 */}
        <div className="flex w-72 shrink-0 flex-col rounded-md border">
          <div className="flex items-center gap-2 border-b px-2 py-1.5">
            <span className="flex-1 text-sm font-medium">{t('메뉴')}</span>
            <Button size="sm" variant="outline" onClick={addGroup}>
              <FolderPlus />
              {t('메뉴 추가')}
            </Button>
          </div>
          <ul className="min-h-0 flex-1 overflow-auto p-1 text-sm" aria-label={t('코드 생성 메뉴')}>
            {groups.length === 0 && <li className="p-3 text-xs text-muted-foreground">{t('메뉴가 없습니다. "메뉴 추가" 로 만드세요.')}</li>}
            {groups.map((g, gIndex) => (
              <li key={g.id}>
                <TreeRow
                  label={g.name || t('(이름 없음)')}
                  active={selection?.groupId === g.id && !selection.templateId}
                  onSelect={() => setSelection({ groupId: g.id })}
                  onUp={gIndex > 0 ? () => moveGroup(gIndex, -1) : undefined}
                  onDown={gIndex < groups.length - 1 ? () => moveGroup(gIndex, 1) : undefined}
                  onAdd={() => addTemplate(g.id)}
                  onRemove={() => void removeGroup(g)}
                  bold
                />
                {g.templateInfos.length > 0 && (
                  <ul className="ml-4 border-l pl-1">
                    {g.templateInfos.map((tpl, tIndex) => (
                      <li key={tpl.id}>
                        <TreeRow
                          label={tpl.name || t('(이름 없음)')}
                          active={selection?.templateId === tpl.id}
                          onSelect={() => setSelection({ groupId: g.id, templateId: tpl.id })}
                          onUp={tIndex > 0 ? () => moveTemplate(g, tIndex, -1) : undefined}
                          onDown={tIndex < g.templateInfos.length - 1 ? () => moveTemplate(g, tIndex, 1) : undefined}
                          onRemove={() => void removeTemplate(g, tpl)}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </div>

        {/* 선택한 항목 */}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {!group && <p className="p-4 text-sm text-muted-foreground">{t('왼쪽에서 메뉴나 하위 메뉴를 고르세요.')}</p>}
          {group && !template && (
            <div className="flex flex-col gap-3">
              <label className="flex items-center gap-2 text-sm">
                <span className="w-24 shrink-0 font-medium">{t('메뉴 이름')}</span>
                <Input value={group.name} onChange={(e) => updateGroup(group.id, { name: e.target.value })} aria-label={t('메뉴 이름')} />
              </label>
              <p className="text-xs text-muted-foreground">
                {t('메뉴는 하위 메뉴(템플릿)를 묶습니다. 하위 메뉴{0}{1}개.', ' ', group.templateInfos.length)}
              </p>
              <div>
                <Button size="sm" variant="outline" onClick={() => addTemplate(group.id)}>
                  <Plus />
                  {t('하위 메뉴 추가')}
                </Button>
              </div>
            </div>
          )}
          {group && template && (
            <TemplateEditor
              key={template.id}
              conuid={conuid}
              template={template}
              onChange={(patch) => updateTemplate(group.id, template.id, patch)}
            />
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-2">
        {dirty && <span className="mr-auto text-xs text-amber-600 dark:text-amber-400">{t('적용하지 않은 변경이 있습니다.')}</span>}
        <Button variant="outline" disabled={busy} onClick={() => void restoreDefault()}>{t('기본값으로')}</Button>
        <Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>
          <Upload />
          {t('가져오기')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label={t('가져올 설정 파일')}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void importFile(file);
          }}
        />
        <Button variant="outline" disabled={busy} onClick={() => void exportFile()}>
          <Download />
          {t('내보내기')}
        </Button>
        <Button disabled={busy || !dirty} onClick={() => void apply()}>{t('적용')}</Button>
      </div>
    </div>
  );
}

function TreeRow({ label, active, onSelect, onUp, onDown, onAdd, onRemove, bold }: {
  label: string;
  active: boolean;
  onSelect: () => void;
  onUp?: () => void;
  onDown?: () => void;
  onAdd?: () => void;
  onRemove: () => void;
  bold?: boolean;
}) {
  return (
    <div className={cn('group flex items-center gap-0.5 rounded px-1 hover:bg-accent/60', active && 'bg-accent')}>
      <button type="button" className={cn('min-w-0 flex-1 truncate py-1 text-left', bold && 'font-medium')} onClick={onSelect} title={label}>
        {label}
      </button>
      <IconButton label={t('{0} 위로', label)} disabled={!onUp} onClick={onUp}><ArrowUp /></IconButton>
      <IconButton label={t('{0} 아래로', label)} disabled={!onDown} onClick={onDown}><ArrowDown /></IconButton>
      {onAdd && <IconButton label={t('{0} 하위 메뉴 추가', label)} onClick={onAdd}><Plus /></IconButton>}
      <IconButton label={t('{0} 삭제', label)} onClick={onRemove}><Trash2 /></IconButton>
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground disabled:opacity-30 [&_svg]:size-3.5"
    >
      {children}
    </button>
  );
}

/** 하위 메뉴(템플릿) 편집: 이름, 보기 방식, 템플릿(JEXL), 예제 테이블 결과 */
function TemplateEditor({ conuid, template, onChange }: { conuid: string; template: TemplateItem; onChange: (patch: Partial<TemplateItem>) => void }) {
  // 입력할 때마다 실행하지 않고 잠깐 멈췄을 때 서버에서 결과를 만든다(늦게 온 이전 결과는 버린다)
  const [result, setResult] = useState<TemplateResult | null>(null);
  useEffect(() => {
    let alive = true;
    const source = template.main;
    const timer = window.setTimeout(() => {
      if (!source.trim()) {
        setResult(null);
        return;
      }
      void previewTemplate(conuid, source).then((next) => alive && setResult(next));
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [conuid, template.main]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <label className="flex min-w-64 flex-1 items-center gap-2">
          <span className="w-24 shrink-0 font-medium">{t('하위 메뉴 이름')}</span>
          <Input value={template.name} onChange={(e) => onChange({ name: e.target.value })} aria-label={t('하위 메뉴 이름')} />
        </label>
        <fieldset className="flex items-center gap-3">
          <legend className="sr-only">{t('보기 방식')}</legend>
          <span className="font-medium">{t('보기 방식')}</span>
          <label className="flex items-center gap-1">
            <input type="radio" name={`viewMode-${template.id}`} checked={template.viewMode !== 'dialog'} onChange={() => onChange({ viewMode: 'editor' })} />
            {t('편집기에 넣기')}
          </label>
          <label className="flex items-center gap-1">
            <input type="radio" name={`viewMode-${template.id}`} checked={template.viewMode === 'dialog'} onChange={() => onChange({ viewMode: 'dialog' })} />
            {t('결과 창')}
          </label>
        </fieldset>
      </div>
      <div className="flex min-h-40 flex-[3] flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">{t('템플릿(JEXL) — ${식} 출력, 맨 앞 $$ 줄은 if / for. 변수 table, columns, 도우미 h: (도움말 참고)')}</span>
        <LazyCodeViewer
          value={template.main}
          language="jexl-template"
          label={t('템플릿')}
          className="min-h-0 flex-1 overflow-hidden rounded-md border"
          onChange={(value) => onChange({ main: value })}
        />
      </div>
      <div className="flex min-h-32 flex-[2] flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">{t('결과 확인(예제 테이블 test_table)')}</span>
        {result && !result.ok
          ? <FormAlert type="error">{t('템플릿 오류 : {0}', result.error)}</FormAlert>
          : <LazyCodeViewer value={result?.ok ? result.value : ''} label={t('결과 확인')} className="min-h-0 flex-1 overflow-hidden rounded-md border" />}
      </div>
    </div>
  );
}

const ADVANCED_KEYS: { key: PrefKey; label: string; desc: string }[] = [
  { key: 'main.database.setting', label: t('화면 설정'), desc: t('레이아웃 등 SQL 작업 화면 설정') },
  { key: 'tool.table.export', label: t('테이블 명세서 내보내기'), desc: t('마지막으로 쓴 명세서 파일 이름, 컬럼') },
  { key: 'tool.table_data.export', label: t('테이블 데이터 내보내기'), desc: t('마지막으로 쓴 데이터 내보내기 설정') },
  { key: 'main.contextmenu.serviceobject', label: t('코드 생성 템플릿'), desc: t('코드 생성 설정 원본 값') },
  { key: 'main.converttext.sqleditor', label: t('텍스트 변환'), desc: t('편집기 텍스트 변환 설정') },
  { key: 'multiple.database.sqlexecute', label: t('여러 DB SQL 실행'), desc: t('마지막 SQL 과 고른 DB') },
];

/** 저장된 설정 값을 JSON 으로 직접 고친다(이전 React 화면의 기능 유지) */
function AdvancedSettings({ conuid }: { conuid: string }) {
  const [key, setKey] = useState<PrefKey>('main.database.setting');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setError(null);
    fetchPreference(conuid, key)
      .then((text) => {
        try {
          setValue(text ? JSON.stringify(JSON.parse(text), null, 2) : '');
        } catch {
          setValue(text);
        }
      })
      .catch((e: Error) => setError(e.message));
  }, [conuid, key]);

  const save = async (text: string, message: string) => {
    if (text.trim()) {
      try {
        JSON.parse(text);
      } catch {
        setError(t('JSON 형식이 아닙니다.'));
        return;
      }
    }
    setBusy(true);
    try {
      await savePreference(conuid, key, text.trim() ? JSON.stringify(JSON.parse(text)) : '');
      setError(null);
      toast.success(message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const current = ADVANCED_KEYS.find((item) => item.key === key);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {error && <FormAlert type="error">{error}</FormAlert>}
      <label className="flex items-center gap-2 text-sm">
        <span className="font-medium">{t('설정')}</span>
        <Select value={key} onChange={(e) => setKey(e.target.value as PrefKey)} className="w-64">
          {ADVANCED_KEYS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </Select>
      </label>
      <p className="text-xs text-muted-foreground">
        {t('{0}. 값이 비어 있으면 기본값을 씁니다.', current?.desc)}
      </p>
      <Textarea aria-label={t('{0} 값(JSON)', current?.label)} value={value} onChange={(e) => setValue(e.target.value)} className="min-h-0 flex-1 font-mono text-xs" spellCheck={false} />
      <div className="flex justify-end gap-2 border-t pt-2">
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            if (!await confirmDialog({ title: t('설정 초기화'), message: t('{0} 설정을 기본값으로 되돌릴까요?', current?.label), confirmLabel: t('되돌리기'), destructive: true })) return;
            setValue('');
            void save('', t('기본값으로 되돌렸습니다. 화면을 새로 열면 적용됩니다.'));
          }}
        >
          {t('기본값으로')}
        </Button>
        <Button disabled={busy} onClick={() => void save(value, t('저장했습니다. 화면을 새로 열면 적용됩니다.'))}>{t('저장')}</Button>
      </div>
    </div>
  );
}
