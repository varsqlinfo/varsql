/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
import type { ReactNode } from 'react';
import type { TemplateGroup, TemplateItem } from './contextMenuSettings';
import type { TreeDropPosition, TreeItem, TreeNodeButton } from '@/common/components/tree/DaraTreeView';
import type { TemplateResult } from '@/common/utils/template';
import { Download, FolderPlus, Plus, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { LoadingView } from '@/common/components/StatusView';
import { DaraTreeView } from '@/common/components/tree/DaraTreeView';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { cn } from '@/common/utils/cn';
import { LEGACY_TEMPLATE_MESSAGE } from '@/common/utils/template';
import { saveBlob } from '@/http/download';
import { FormAlert } from '@/layouts/AuthLayout';
import { hasLegacyTemplate, moveMenuNode, newGroup, newTemplate, parseContextMenuSettings, toContextMenuValue, validateContextMenu } from './contextMenuSettings';

type MenuNode = { groupId: string; templateId?: string };
type Selection = MenuNode | null;

/** 트리의 맨 위 노드(그리지 않는다) */
const TREE_ROOT = { id: 'menu-root', text: '' };

/** 트리 노드 id. 메뉴와 하위 메뉴의 id 가 겹쳐도 다르게 */
function nodeId(node: MenuNode): string {
  return node.templateId ? `t:${node.groupId}:${node.templateId}` : `g:${node.groupId}`;
}

export interface CodeTemplateEditorProps {
  /** 편집 대상(범위)을 가리키는 값. 바뀌면 다시 읽는다 */
  sourceKey: string;
  /** 저장 값(JSON 문자열 : 메뉴 배열) */
  load: () => Promise<string>;
  /** 저장. 빈 문자열은 그 범위를 비운다("기본값으로") */
  save: (value: string) => Promise<void>;
  /** 예제 테이블로 템플릿 실행. 바뀌지 않는 함수(useCallback)를 넘긴다 */
  preview: (main: string) => Promise<TemplateResult>;
  onDirtyChange?: (dirty: boolean) => void;
  /** "기본값으로" 확인 문구 / 끝난 뒤 알림 */
  resetMessage: string;
  resetDone: string;
  /** 목록 위에 보여 줄 안내(물려받는 메뉴 등) */
  notice?: ReactNode;
  /** 메뉴가 없을 때 문구 */
  emptyText?: string;
}

/**
 * 코드 생성 템플릿 편집(기존 contextMenuSetting.jsp): 메뉴 / 하위 메뉴 트리, 템플릿 편집, 예제 테이블로 결과 확인.
 * 개인 설정(도구 > 설정)과 매니저의 공통 / DB 별 설정이 함께 쓴다 — 읽기 / 저장 / 실행은 props 로 받는다.
 */
export function CodeTemplateEditor({ sourceKey, load: loadValue, save, preview, onDirtyChange, resetMessage, resetDone, notice, emptyText }: CodeTemplateEditorProps) {
  const [groups, setGroups] = useState<TemplateGroup[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirtyState] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // 대상을 빠르게 바꿨을 때 늦게 온 이전 응답은 버린다
  const loadSeq = useRef(0);

  const setDirty = (value: boolean) => {
    setDirtyState(value);
    onDirtyChange?.(value);
  };

  const load = async () => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    try {
      const parsed = parseContextMenuSettings(await loadValue());
      if (seq !== loadSeq.current) return;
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
      if (seq !== loadSeq.current) return;
      setGroups([]);
      setSelection(null);
      setError((e as Error).message);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // 대상(sourceKey)이 바뀔 때만 다시 읽는다
  }, [sourceKey]);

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

  // 왼쪽 메뉴 트리 : 메뉴 > 하위 메뉴
  const { treeItems, nodes } = useMemo(() => {
    const items: TreeItem[] = [];
    const map = new Map<string, MenuNode>();
    const add = (node: MenuNode, pid: string, text: string) => {
      items.push({ id: nodeId(node), pid, text: text || t('(이름 없음)') });
      map.set(nodeId(node), node);
    };
    for (const g of groups) {
      add({ groupId: g.id }, TREE_ROOT.id, g.name);
      for (const tpl of g.templateInfos) add({ groupId: g.id, templateId: tpl.id }, nodeId({ groupId: g.id }), tpl.name);
    }
    return { treeItems: items, nodes: map };
  }, [groups]);

  const removeNode = (id: string) => {
    const node = nodes.get(id);
    const target = groups.find((item) => item.id === node?.groupId);
    if (!node || !target) return;
    const item = target.templateInfos.find((tpl) => tpl.id === node.templateId);
    if (item) void removeTemplate(target, item);
    else if (!node.templateId) void removeGroup(target);
  };

  // 끌어 놓기 : 같은 단계 · 같은 메뉴 안에서 순서만 바꾼다
  const onMove = (id: string, targetId: string, position: TreeDropPosition) => {
    const drag = nodes.get(id);
    const drop = nodes.get(targetId);
    const moved = drag && drop ? moveMenuNode(groups, drag, drop, position) : null;
    if (moved) update(moved);
    else toast.info(drag?.templateId ? t('하위 메뉴는 같은 메뉴 안에서만 순서를 바꿀 수 있습니다.') : t('메뉴는 메뉴끼리만 순서를 바꿀 수 있습니다.'));
  };

  // 끄는 동안 : 놓을 수 없는 위치는 트리가 ✖ 로 보여 준다
  const canMove = (id: string, targetId: string, position: TreeDropPosition) => {
    const drag = nodes.get(id);
    const drop = nodes.get(targetId);
    return !!drag && !!drop && moveMenuNode(groups, drag, drop, position) !== null;
  };

  const addTemplateTo = (id: string) => {
    const node = nodes.get(id);
    if (node) addTemplate(node.groupId);
  };
  const selectNode = (id: string) => {
    const node = nodes.get(id);
    if (node) setSelection(node);
  };

  const treeButtons: TreeNodeButton[] = [
    { name: 'add', title: t('하위 메뉴 추가'), icon: 'add', visible: (id) => nodes.get(id)?.templateId === undefined, onClick: (id) => addTemplateTo(id) },
    { name: 'delete', title: t('삭제'), icon: 'delete', onClick: removeNode },
  ];

  /** 저장 전 확인(템플릿은 서버에서 예제 테이블로 실행). 오류가 있으면 그 항목을 고르고 알린다 */
  const checked = async (): Promise<boolean> => {
    setBusy(true);
    try {
      const invalid = await validateContextMenu(groups, preview);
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
      await save(JSON.stringify(toContextMenuValue(groups)));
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
    if (!await confirmDialog({ title: t('기본값으로'), message: resetMessage, confirmLabel: t('되돌리기'), destructive: true })) return;
    setBusy(true);
    try {
      await save('');
      await load();
      toast.success(resetDone);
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
      {notice}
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
          {groups.length === 0 && <p className="p-3 text-xs text-muted-foreground">{emptyText ?? t('메뉴가 없습니다. "메뉴 추가" 로 만드세요.')}</p>}
          <div className={cn('min-h-0 flex-1 p-1', groups.length === 0 && 'hidden')}>
            <DaraTreeView
              label={t('코드 생성 메뉴')}
              items={treeItems}
              rootNode={TREE_ROOT}
              showRoot={false}
              // 메뉴가 많아도 화면이 길어지지 않게 높이를 정하고, 넘치면 트리 안에서 스크롤한다
              height={450}
              selectedId={selection ? nodeId(selection) : undefined}
              onSelect={selectNode}
              buttons={treeButtons}
              onMove={onMove}
              canMove={canMove}
              onDeleteKey={removeNode}
            />
          </div>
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
              preview={preview}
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

/** 하위 메뉴(템플릿) 편집: 이름, 보기 방식, 템플릿(JEXL), 예제 테이블 결과 */
function TemplateEditor({ preview, template, onChange }: { preview: (main: string) => Promise<TemplateResult>; template: TemplateItem; onChange: (patch: Partial<TemplateItem>) => void }) {
  // 입력할 때마다 실행하지 않고 잠깐 멈췄을 때 서버에서 결과를 만든다(늦게 온 이전 결과는 버린다)
  // 다른 하위 메뉴를 골라도 편집기는 다시 만들지 않는다(문서만 바꾼다 — 다시 만들면 고를 때마다 깜박인다)
  const [result, setResult] = useState<TemplateResult | null>(null);
  const shownId = useRef<string | null>(null);
  useEffect(() => {
    let alive = true;
    const source = template.main;
    // 다른 하위 메뉴로 바꿨을 때는 기다리지 않고 바로 결과를 만든다
    const delay = shownId.current === template.id ? 400 : 0;
    shownId.current = template.id;
    const timer = window.setTimeout(() => {
      if (!source.trim()) {
        setResult(null);
        return;
      }
      void preview(source).then((next) => alive && setResult(next));
    }, delay);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [preview, template.id, template.main]);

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
          path={`code-template/${template.id}`}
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
