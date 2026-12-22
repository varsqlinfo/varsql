import type { EditorSettings, RenderWhitespace } from './editorSettings';
import type { DaraFormHandle, FormFieldDef } from '@/common/components/form/DaraFormView';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DaraFormView } from '@/common/components/form/DaraFormView';
import { LoadingView } from '@/common/components/StatusView';
import { Button } from '@/common/components/ui/button';
import { t } from '@/common/i18n';
import { FormAlert } from '@/layouts/AuthLayout';
import {
  DEFAULT_EDITOR_SETTINGS,
  FONT_FAMILIES,
  FONT_SIZE_RANGE,
  loadEditorSettings,
  normalizeEditorSettings,
  RENDER_WHITESPACES,
  saveEditorSettings,
  TAB_SIZES,
} from './editorSettings';

const SAMPLE_SQL = 'SELECT\n\tu.user_id,\n\tu.user_name\nFROM users u\nWHERE u.use_yn = \'Y\'\nORDER BY u.user_id;';

function whitespaceLabel(value: RenderWhitespace): string {
  if (value === 'boundary') return t('단어 사이만 빼고 표시');
  if (value === 'all') return t('모두 표시');
  return t('표시 안 함');
}

function isSame(a: EditorSettings, b: EditorSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 폼의 체크 값(값 하나짜리 checkbox 는 'Y' 또는 빈 값, 배열일 수도 있다) */
function isChecked(value: unknown): boolean {
  return Array.isArray(value) ? value.includes('Y') : value === 'Y' || value === true;
}

/** 글자 크기 입력이 범위 안의 정수인지 */
export function isValidFontSize(value: unknown): boolean {
  const text = String(value ?? '').trim();
  return /^\d+$/.test(text) && Number(text) >= FONT_SIZE_RANGE.min && Number(text) <= FONT_SIZE_RANGE.max;
}

/** 설정 → 폼 값 */
export function toEditorFormValues(value: EditorSettings): Record<string, unknown> {
  return {
    fontFamily: value.fontFamily,
    fontSize: String(value.fontSize),
    tabSize: String(value.tabSize),
    insertSpaces: value.insertSpaces ? 'space' : 'tab',
    renderWhitespace: value.renderWhitespace,
    lineNumbers: value.lineNumbers ? 'Y' : '',
    wordWrap: value.wordWrap ? 'Y' : '',
    minimap: value.minimap ? 'Y' : '',
  };
}

/** 폼 값 → 설정. 글자 크기가 틀리면 fallback 의 크기를 쓴다 */
export function fromEditorFormValues(values: Record<string, unknown>, fallback: EditorSettings): EditorSettings {
  return normalizeEditorSettings({
    fontFamily: values.fontFamily,
    fontSize: isValidFontSize(values.fontSize) ? Number(values.fontSize) : fallback.fontSize,
    tabSize: Number(values.tabSize),
    insertSpaces: values.insertSpaces !== 'tab',
    renderWhitespace: values.renderWhitespace,
    lineNumbers: isChecked(values.lineNumbers),
    wordWrap: isChecked(values.wordWrap),
    minimap: isChecked(values.minimap),
  });
}

/** 라이브러리가 넣는 "선택" 빈 항목을 뺀다(모든 선택 칸에 값이 있어야 한다) */
const NO_EMPTY_OPTION = { disableDefaultOption: true };

/** Editor 설정 폼 필드. 저장된 글꼴이 목록에 없으면(직접 넣은 값) 목록에 더한다 */
export function editorFormFields(savedFontFamily: string): FormFieldDef[] {
  const fonts: string[] = [...FONT_FAMILIES];
  if (savedFontFamily && !fonts.includes(savedFontFamily)) fonts.unshift(savedFontFamily);
  const check = (name: string, label: string) => ({ name, label, renderType: 'checkbox', listItem: { list: [{ label: t('사용'), value: 'Y' }] } });
  return [
    {
      name: 'fontFamily',
      label: t('글꼴'),
      renderType: 'dropdown',
      rendererOptions: NO_EMPTY_OPTION,
      description: t('PC 에 설치된 글꼴만 적용됩니다.'),
      listItem: { list: [{ label: t('기본 글꼴'), value: '' }, ...fonts.map((item) => ({ label: item, value: item }))] },
    },
    { name: 'fontSize', label: t('글자 크기(px)'), renderType: 'number', required: true, rule: { minimum: FONT_SIZE_RANGE.min, maximum: FONT_SIZE_RANGE.max } },
    { name: 'tabSize', label: t('탭 크기'), renderType: 'dropdown', rendererOptions: NO_EMPTY_OPTION, listItem: { list: TAB_SIZES.map((item) => ({ label: t('{0}칸', item), value: String(item) })) } },
    { name: 'insertSpaces', label: t('탭 키 입력'), renderType: 'dropdown', rendererOptions: NO_EMPTY_OPTION, listItem: { list: [{ label: t('공백으로 넣기'), value: 'space' }, { label: t('탭 문자로 넣기'), value: 'tab' }] } },
    { name: 'renderWhitespace', label: t('공백 문자'), renderType: 'dropdown', rendererOptions: NO_EMPTY_OPTION, listItem: { list: RENDER_WHITESPACES.map((item) => ({ label: whitespaceLabel(item), value: item })) } },
    check('lineNumbers', t('줄 번호 표시')),
    check('wordWrap', t('자동 줄바꿈을 켠 상태로 시작')),
    check('minimap', t('미니맵을 켠 상태로 시작')),
  ] as FormFieldDef[];
}

/** 설정 > Editor 설정: SQL 편집기의 글꼴, 탭, 화면 표시. 값은 VTPREFERENCES(main.sqleditor.setting)에 저장한다 */
export function EditorSettingsSection({ conuid, onDirtyChange }: { conuid: string; onDirtyChange: (dirty: boolean) => void }) {
  const formRef = useRef<DaraFormHandle>(null);
  const [saved, setSaved] = useState<EditorSettings | null>(null);
  // 폼의 현재 값(미리 보기, 바뀜 표시)
  const [values, setValues] = useState<Record<string, unknown>>(() => toEditorFormValues(DEFAULT_EDITOR_SETTINGS));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void loadEditorSettings(conuid).then((value) => {
      if (!active) return;
      setSaved(value);
      setValues(toEditorFormValues(value));
    });
    return () => {
      active = false;
    };
  }, [conuid]);

  const fields = useMemo(() => editorFormFields(saved?.fontFamily ?? ''), [saved?.fontFamily]);
  const fontSizeValid = isValidFontSize(values.fontSize);
  const current = fromEditorFormValues(values, saved ?? DEFAULT_EDITOR_SETTINGS);
  const dirty = saved !== null && (!isSame(current, saved) || !fontSizeValid);

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const save = async (value: EditorSettings, message: string) => {
    setBusy(true);
    try {
      const next = await saveEditorSettings(conuid, value);
      setSaved(next);
      setValues(toEditorFormValues(next));
      formRef.current?.setValues(toEditorFormValues(next));
      setError(null);
      toast.success(message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const apply = () => {
    // 폼 검증(글자 크기 범위)에 걸리면 오류가 입력 칸 아래에 보인다
    const checked = formRef.current?.validate<Record<string, unknown>>();
    if (!checked || !isValidFontSize(checked.fontSize) || !saved) return;
    void save(fromEditorFormValues(checked, saved), t('Editor 설정을 저장했습니다. 열려 있는 편집기에 바로 적용됩니다.'));
  };

  if (saved === null) return <LoadingView compact className="py-6" />;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {error && <FormAlert type="error">{error}</FormAlert>}
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto pr-1">
        <DaraFormView
          ref={formRef}
          fields={fields}
          initialValues={values}
          position="left-left"
          labelWidth="200px"
          onSubmit={apply}
          onChange={setValues}
          aria-label={t('Editor 설정')}
        />
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">{t('미리 보기')}</span>
          <pre
            aria-label={t('미리 보기')}
            className="overflow-auto rounded-md border bg-muted/40 p-3"
            style={{ fontSize: current.fontSize, fontFamily: current.fontFamily || 'Consolas, \'Courier New\', monospace', tabSize: current.tabSize, whiteSpace: current.wordWrap ? 'pre-wrap' : 'pre' }}
          >
            {current.insertSpaces ? SAMPLE_SQL.replaceAll('\t', ' '.repeat(current.tabSize)) : SAMPLE_SQL}
          </pre>
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t pt-2">
        <Button variant="outline" disabled={busy} onClick={() => void save({ ...DEFAULT_EDITOR_SETTINGS }, t('Editor 설정을 기본값으로 되돌렸습니다.'))}>{t('기본값으로')}</Button>
        <Button disabled={busy || !dirty} onClick={apply}>{t('적용')}</Button>
      </div>
    </div>
  );
}
