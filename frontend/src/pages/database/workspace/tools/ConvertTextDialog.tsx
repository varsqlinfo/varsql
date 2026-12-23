import type { TemplateResult } from '@/common/utils/template';
import { CircleHelp, Copy, Wand2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Select } from '@/common/components/ui/select';
import { Textarea } from '@/common/components/ui/textarea';
import { t } from '@/common/i18n';
import { copyText } from '@/common/utils/clipboard';
import { isLegacyTemplate, LEGACY_TEMPLATE_MESSAGE } from '@/common/utils/template';
import { FormAlert } from '@/layouts/AuthLayout';
import { fetchPreference, savePreference } from '../apis/tools';
import { TemplateHelpDialog } from './TemplateHelpDialog';
import { runUserTemplate } from './userTemplates';

/** 텍스트 변환 템플릿(설정 main.converttext.sqleditor 의 항목) */
export interface ConvertTemplate {
  key: string;
  name: string;
  code: string;
}

export type SplitChar = 'newline' | 'tab' | 'comma' | 'space';

export const SPLIT_CHARS: { value: SplitChar; label: string; char: string }[] = [
  { value: 'newline', label: t('줄바꿈(\\n)'), char: '\n' },
  { value: 'tab', label: t('탭(\\t)'), char: '\t' },
  { value: 'comma', label: t('쉼표(,)'), char: ',' },
  { value: 'space', label: t('공백'), char: ' ' },
];

/** 설정 값(JSON 문자열) → 템플릿 목록. 형식이 틀리면 빈 목록 */
export function parseConvertTemplates(value: string): ConvertTemplate[] {
  try {
    const list = JSON.parse(value) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
      .map((item) => ({ key: String(item.key ?? ''), name: String(item.name ?? item.key ?? ''), code: String(item.code ?? '') }))
      .filter((item) => item.key);
  } catch {
    return [];
  }
}

/**
 * 텍스트를 나눈다(기존 convertTextToTemplate 과 같음).
 * 따옴표 템플릿(single / javascript, double / java)은 해당 따옴표와 \ 를 escape 한다.
 */
export function splitText(text: string, split: SplitChar, type: string): string[] {
  // 편집기(Windows)는 줄 끝이 \r\n 이다. 나누기 전에 \n 으로 맞춘다
  let value = text.replace(/\r\n?/g, '\n');
  if (type === 'single' || type === 'javascript') {
    value = value.replace(/\\/g, '\\\\').replace(/'/g, '\\\'');
  } else if (type === 'double' || type === 'java') {
    value = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }
  const char = SPLIT_CHARS.find((item) => item.value === split)?.char ?? '\n';
  return value.split(char);
}

/** 텍스트를 나눠 템플릿(JEXL, 서버 실행)에 넣는다. 템플릿 변수 : datas([{ text }]), items(문자열 목록) */
export function convertText(conuid: string, text: string, split: SplitChar, type: string, template: string): Promise<TemplateResult> {
  const items = splitText(text, split, type);
  return runUserTemplate(conuid, template, { datas: items.map((item) => ({ text: item })), items });
}

const CONVERT_TEXT_KEY = 'main.converttext.sqleditor';

/** 편집기 텍스트 변환(기존 SQL 툴바 "텍스트 변환"). 템플릿은 DB 설정 > 텍스트 변환 에서 바꾼다 */
export function ConvertTextDialog({ conuid, open, initialText, onClose, onInsert }: {
  conuid: string;
  open: boolean;
  initialText: string;
  onClose: () => void;
  onInsert: (text: string) => void;
}) {
  const [templates, setTemplates] = useState<ConvertTemplate[]>([]);
  const [type, setType] = useState('');
  const [split, setSplit] = useState<SplitChar>('newline');
  const [text, setText] = useState(initialText);
  const [template, setTemplate] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // 저장된 템플릿이 예전 Handlebars 형식인지(기본값으로 다시 만들도록 안내)
  const legacy = templates.some((item) => isLegacyTemplate(item.code));
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    fetchPreference(conuid, CONVERT_TEXT_KEY)
      .then((value) => {
        if (!alive) return;
        const list = parseConvertTemplates(value);
        setTemplates(list);
        setType(list[0]?.key ?? '');
        setTemplate(list[0]?.code ?? '');
        setError(list.length === 0 ? t('텍스트 변환 템플릿이 없습니다. 아래 "기본값으로" 를 눌러 기본 템플릿을 만드세요.') : '');
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [conuid, open, reload]);

  const run = async (): Promise<string | null> => {
    setBusy(true);
    try {
      const converted = await convertText(conuid, text, split, type, template);
      if (!converted.ok) {
        setError(t('템플릿 오류: {0}', converted.error));
        return null;
      }
      setError('');
      setResult(converted.value);
      return converted.value;
    } finally {
      setBusy(false);
    }
  };

  /** 저장된 텍스트 변환 템플릿을 지우고 기본 템플릿(JEXL)을 쓴다 */
  const restoreDefault = async () => {
    try {
      await savePreference(conuid, CONVERT_TEXT_KEY, '');
      setReload((value) => value + 1);
      toast.success(t('기본 텍스트 변환 템플릿으로 되돌렸습니다.'));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const footer = (
    <>
      <Button variant="outline" className="mr-auto" onClick={() => setHelpOpen(true)}>
        <CircleHelp />
        {t('도움말')}
      </Button>
      <Button variant="outline" onClick={onClose}>{t('취소')}</Button>
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => void run().then((value) => {
          if (value != null) void copyText(value).then(() => toast.success(t('복사했습니다.')));
        })}
      >
        <Copy />
        {t('복사')}
      </Button>
      <Button
        disabled={busy}
        onClick={() => void run().then((value) => {
          if (value != null) onInsert(value);
        })}
      >
        {t('편집기에 넣기')}
      </Button>
    </>
  );

  return (
    <Dialog open={open} title={t('텍스트 변환')} onClose={onClose} className="max-w-5xl" footer={footer}>
      <div className="flex flex-col gap-3">
        {error && <FormAlert type="error">{error}</FormAlert>}
        {(legacy || templates.length === 0) && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
            <span className="flex-1">{legacy ? LEGACY_TEMPLATE_MESSAGE : t('저장된 텍스트 변환 템플릿이 없습니다.')}</span>
            <Button size="sm" variant="outline" onClick={() => void restoreDefault()}>{t('기본값으로')}</Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">
            <span className="font-medium">{t('템플릿')}</span>
            <Select
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setTemplate(templates.find((item) => item.key === e.target.value)?.code ?? '');
              }}
              className="w-40"
              aria-label={t('템플릿')}
            >
              {templates.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}
            </Select>
          </label>
          <label className="flex items-center gap-2">
            <span className="font-medium">{t('나누는 문자')}</span>
            <Select value={split} onChange={(e) => setSplit(e.target.value as SplitChar)} className="w-36" aria-label={t('나누는 문자')}>
              {SPLIT_CHARS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </Select>
          </label>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void run()}>
            <Wand2 />
            {t('변환')}
          </Button>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t('데이터')}</span>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} className="h-72 font-mono text-xs" spellCheck={false} aria-label={t('데이터')} />
          </label>
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t('템플릿(JEXL : datas[i].text, items) — 이 창에서 고친 내용은 저장되지 않습니다')}</span>
              <Textarea value={template} onChange={(e) => setTemplate(e.target.value)} className="h-32 font-mono text-xs" spellCheck={false} aria-label={t('템플릿 내용')} />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t('결과')}</span>
              <Textarea value={result} readOnly className="h-32 font-mono text-xs" aria-label={t('변환 결과')} />
            </label>
          </div>
        </div>
      </div>
      <TemplateHelpDialog open={helpOpen} topic="text" onClose={() => setHelpOpen(false)} />
    </Dialog>
  );
}
