import type { AiPrompt, AiPromptContents, AiPromptLanguage, AiPromptVersion } from '../aiApis';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { confirmDialog } from '@/common/components/ConfirmDialog';
import { LazyDiffViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Select } from '@/common/components/ui/select';
import { t } from '@/common/i18n';
import { AI_PROMPT_LANGUAGES, fetchAiPrompt, fetchAiPromptVersion, fetchAiPromptVersions, publishAiPrompt, restoreAiPromptVersion } from '../aiApis';

/** 비교 대상: 지금 편집 중인 내용 또는 버전 번호 */
type Target = 'editing' | number;

interface Props {
  open: boolean;
  prompt: AiPrompt;
  /** 지금 화면에서 편집 중인 내용(저장 전) */
  editing: AiPromptContents;
  onClose: () => void;
  /** 게시 / 되돌리기로 프롬프트가 바뀌었다 */
  onChanged: (prompt: AiPrompt) => void;
}

export function aiPromptActionLabel(action: string): string {
  switch (action) {
    case 'CREATE': return t('등록');
    case 'SAVE': return t('수정');
    case 'RESTORE': return t('되돌리기');
    default: return action;
  }
}

const LANGUAGE_LABEL: Record<AiPromptLanguage, string> = { ko: '한국어', en: 'English', ja: '日本語', zh: '中文' };

/** 비교 대상의 기본값: 고른 버전의 바로 앞 버전, 없으면 편집 중인 내용 */
export function defaultCompareTarget(versions: Pick<AiPromptVersion, 'version'>[], selected: number): Target {
  const previous = versions.map((item) => item.version).filter((version) => version < selected).sort((a, b) => b - a)[0];
  return previous ?? 'editing';
}

/** AI 프롬프트 버전 이력: 버전을 골라 다른 버전 / 편집 중인 내용과 비교하고, 게시하거나 그 내용으로 되돌린다 */
export function AiPromptHistoryDialog({ open, prompt, editing, onClose, onChanged }: Props) {
  const [versions, setVersions] = useState<AiPromptVersion[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [target, setTarget] = useState<Target>('editing');
  const [language, setLanguage] = useState<AiPromptLanguage>('ko');
  const [contents, setContents] = useState<Record<number, AiPromptContents>>({});
  const [busy, setBusy] = useState(false);

  const loadVersions = async (promptId: string) => {
    const list = await fetchAiPromptVersions(promptId);
    setVersions(list);
    return list;
  };

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setContents({});
    fetchAiPromptVersions(prompt.promptId).then((list) => {
      if (!alive) return;
      setVersions(list);
      const first = list[0]?.version ?? null;
      setSelected(first);
      setTarget(first == null ? 'editing' : defaultCompareTarget(list, first));
    }).catch((e: Error) => toast.error(e.message));
    return () => {
      alive = false;
    };
  }, [open, prompt.promptId]);

  // 고른 버전과 비교 대상의 내용을 필요할 때 불러온다
  useEffect(() => {
    if (!open) return;
    const need = [selected, target].filter((item): item is number => typeof item === 'number' && !(item in contents));
    if (need.length === 0) return;
    let alive = true;
    Promise.all(need.map((version) => fetchAiPromptVersion(prompt.promptId, version))).then((items) => {
      if (!alive) return;
      setContents((prev) => ({ ...prev, ...Object.fromEntries(items.map((item) => [item.version, item.contents ?? {}])) }));
    }).catch((e: Error) => toast.error(e.message));
    return () => {
      alive = false;
    };
  }, [open, prompt.promptId, selected, target, contents]);

  const select = (version: number) => {
    setSelected(version);
    setTarget(defaultCompareTarget(versions, version));
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const publish = () => {
    if (selected == null) return;
    void run(async () => {
      if (!await confirmDialog({ title: t('프롬프트 게시'), message: t('v{0} 을 게시할까요? 게시한 내용은 다음 AI 요청부터 쓰입니다.', selected), confirmLabel: t('게시') })) return;
      await publishAiPrompt(prompt.promptId, selected);
      toast.success(t('게시했습니다.'));
      await loadVersions(prompt.promptId);
      onChanged(await fetchAiPrompt(prompt.promptId));
    });
  };

  const restore = () => {
    if (selected == null) return;
    void run(async () => {
      if (!await confirmDialog({ title: t('이 버전으로 되돌리기'), message: t('v{0} 의 내용으로 새 버전을 만들까요? 편집 중인 내용은 사라지고, 게시는 따로 해야 합니다.', selected), confirmLabel: t('되돌리기') })) return;
      const item = await restoreAiPromptVersion(prompt.promptId, selected);
      toast.success(t('v{0} 의 내용으로 v{1} 을 만들었습니다.', selected, item.currentVersion));
      const list = await loadVersions(prompt.promptId);
      setSelected(list[0]?.version ?? null);
      onChanged(item);
    });
  };

  const text = (item: Target | null): string | null => {
    if (item == null) return '';
    if (item === 'editing') return editing[language] ?? '';
    return item in contents ? contents[item][language] ?? '' : null;
  };
  const selectedText = text(selected);
  const targetText = text(target);
  const selectedInfo = versions.find((item) => item.version === selected);

  return (
    <Dialog
      open={open}
      title={t('프롬프트 이력 - {0}', prompt.promptName)}
      onClose={onClose}
      className="max-w-6xl"
      footer={<Button variant="outline" onClick={onClose}>{t('닫기')}</Button>}
    >
      <div className="grid gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="max-h-[32rem] overflow-auto rounded border">
          {versions.length === 0 && <p className="p-3 text-sm text-muted-foreground">{t('이력이 없습니다.')}</p>}
          <ul aria-label={t('버전 목록')}>
            {versions.map((item) => (
              <li key={item.version}>
                <button
                  type="button"
                  aria-current={item.version === selected}
                  data-testid={`ai-prompt-version-${item.version}`}
                  className={`flex w-full flex-col gap-0.5 border-b px-3 py-2 text-left text-xs hover:bg-accent ${item.version === selected ? 'bg-accent' : ''}`}
                  onClick={() => select(item.version)}
                >
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    {`v${item.version}`}
                    <span className="font-normal text-muted-foreground">{aiPromptActionLabel(item.versionAction)}</span>
                    {item.published && <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] text-primary-foreground">{t('게시 중')}</span>}
                  </span>
                  <span className="text-muted-foreground">{[item.regDt, item.regId].filter(Boolean).join(' · ')}</span>
                  {item.publishedDt && <span className="text-muted-foreground">{t('게시: {0}', item.publishedDt)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1.5 text-xs">
              {t('비교 대상')}
              <Select
                className="h-8 w-40"
                value={String(target)}
                onChange={(event) => setTarget(event.target.value === 'editing' ? 'editing' : Number(event.target.value))}
              >
                <option value="editing">{t('편집 중인 내용')}</option>
                {versions.filter((item) => item.version !== selected).map((item) => <option key={item.version} value={item.version}>{`v${item.version}`}</option>)}
              </Select>
            </label>
            <label className="flex items-center gap-1.5 text-xs">
              {t('언어')}
              <Select className="h-8 w-28" value={language} onChange={(event) => setLanguage(event.target.value as AiPromptLanguage)}>
                {AI_PROMPT_LANGUAGES.map((item) => <option key={item} value={item}>{LANGUAGE_LABEL[item]}</option>)}
              </Select>
            </label>
            <span className="ml-auto" />
            <Button size="sm" variant="outline" onClick={restore} disabled={busy || selected == null || !!selectedInfo?.current}>{t('이 버전으로 되돌리기')}</Button>
            <Button size="sm" onClick={publish} disabled={busy || selected == null || !!selectedInfo?.published}>{t('이 버전 게시')}</Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('왼쪽: {0} / 오른쪽: {1}', target === 'editing' ? t('편집 중인 내용') : `v${target}`, selected == null ? '-' : `v${selected}`)}
          </p>
          {selectedText == null || targetText == null
            ? <p className="p-3 text-sm text-muted-foreground">{t('불러오는 중…')}</p>
            : (
                <LazyDiffViewer
                  key={`${selected}-${String(target)}-${language}`}
                  className="h-[28rem] rounded border"
                  original={targetText}
                  modified={selectedText}
                  label={t('프롬프트 비교')}
                  language="markdown"
                />
              )}
        </div>
      </div>
    </Dialog>
  );
}
