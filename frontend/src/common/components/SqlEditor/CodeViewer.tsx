import Editor from '@monaco-editor/react';
import { EDITOR_SCROLLBAR, MONACO_CONTAINER_CLASS } from '@/common/components/SqlEditor/options';
import { useDarkMode } from '@/common/hooks/useDarkMode';
import '@/common/components/SqlEditor/monaco';

/** 확장자 → Monaco 언어. 등록한 언어(sql, xml, markdown, jexl-template) 외에는 일반 텍스트 */
export function viewerLanguage(ext: string | null | undefined): string {
  const value = (ext ?? '').toLowerCase();
  if (value === 'sql') return 'sql';
  if (value === 'xml') return 'xml';
  if (value === 'md' || value === 'markdown') return 'markdown';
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
  /** 긴 줄을 화면 너비에서 접는다(글 편집용). 기본은 접지 않는다 */
  wordWrap?: boolean;
  /**
   * 문서 이름. 같은 편집기로 여러 문서를 바꿔 가며 보여 줄 때 준다.
   * 편집기를 다시 만들지 않고 문서(model)만 바꾸므로 깜박이지 않고, 실행 취소 이력도 문서별로 남는다.
   */
  path?: string;
}

/** 코드 보기(기존 codeEditor). onChange 가 없으면 읽기 전용. Monaco 는 이 컴포넌트를 쓸 때 불러온다 */
export default function CodeViewer({ value, language, label, className, onChange, wordWrap = false, path }: CodeViewerProps) {
  const readOnly = !onChange;
  const dark = useDarkMode();
  return (
    <div className={className} role="region" aria-label={label}>
      <Editor
        className={MONACO_CONTAINER_CLASS}
        value={value}
        path={path}
        language={viewerLanguage(language)}
        theme={dark ? 'vs-dark' : 'vs'}
        onChange={onChange ? (next) => onChange(next ?? '') : undefined}
        options={{ readOnly, domReadOnly: readOnly, wordWrap: wordWrap ? 'on' : 'off', minimap: { enabled: false }, scrollbar: EDITOR_SCROLLBAR, contextmenu: false, scrollBeyondLastLine: false, automaticLayout: true, fontSize: 13 }}
      />
    </div>
  );
}
