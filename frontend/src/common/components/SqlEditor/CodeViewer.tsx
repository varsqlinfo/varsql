import Editor from '@monaco-editor/react';
import { EDITOR_SCROLLBAR } from '@/common/components/SqlEditor/options';
import { useDarkMode } from '@/common/hooks/useDarkMode';
import '@/common/components/SqlEditor/monaco';

/** 확장자 → Monaco 언어. 등록한 언어(sql, xml, jexl-template) 외에는 일반 텍스트 */
export function viewerLanguage(ext: string | null | undefined): string {
  const value = (ext ?? '').toLowerCase();
  if (value === 'sql') return 'sql';
  if (value === 'xml') return 'xml';
  if (value === 'jexl' || value === 'jexl-template') return 'jexl-template';
  return 'plaintext';
}

interface CodeViewerProps {
  value: string;
  /** 파일 확장자 또는 언어 */
  language?: string;
  /** 화면에서 읽을 이름 */
  label: string;
  className?: string;
  /** 있으면 편집할 수 있다(값이 바뀔 때마다 호출) */
  onChange?: (value: string) => void;
}

/** 코드 보기(기존 codeEditor). onChange 가 없으면 읽기 전용. Monaco 는 이 컴포넌트를 쓸 때 불러온다 */
export default function CodeViewer({ value, language, label, className, onChange }: CodeViewerProps) {
  const readOnly = !onChange;
  const dark = useDarkMode();
  return (
    <div className={className} role="region" aria-label={label}>
      <Editor
        value={value}
        language={viewerLanguage(language)}
        theme={dark ? 'vs-dark' : 'vs'}
        onChange={onChange ? (next) => onChange(next ?? '') : undefined}
        options={{ readOnly, domReadOnly: readOnly, minimap: { enabled: false }, scrollbar: EDITOR_SCROLLBAR, contextmenu: false, scrollBeyondLastLine: false, automaticLayout: true, fontSize: 13 }}
      />
    </div>
  );
}
