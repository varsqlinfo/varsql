import type { DiffOnMount } from '@monaco-editor/react';
import { DiffEditor } from '@monaco-editor/react';
import { useEffect, useRef } from 'react';
import { viewerLanguage } from '@/common/components/SqlEditor/CodeViewer';
import { EDITOR_SCROLLBAR, MONACO_CONTAINER_CLASS } from '@/common/components/SqlEditor/options';
import { useDarkMode } from '@/common/hooks/useDarkMode';
import '@/common/components/SqlEditor/monaco';

interface DiffViewerProps {
  original: string;
  modified: string;
  label: string;
  className?: string;
  /** 파일 확장자 또는 언어. 기본 sql */
  language?: string;
  /** 두 쪽 모두 고칠 수 있게(기존 도구 > Text Diff). 기본은 읽기 전용 */
  editable?: boolean;
  /** 비교 편집기를 받는다(이전 / 다음 차이로 이동 등) */
  onMount?: DiffOnMount;
}

/** 두 글 비교(기존 codeEditor.diffEditor). editable 이 아니면 읽기 전용 */
export default function DiffViewer({ original, modified, label, className, language = 'sql', editable = false, onMount }: DiffViewerProps) {
  const dark = useDarkMode();
  // @monaco-editor/react 는 닫을 때 모델을 편집기보다 먼저 지워 'TextModel got disposed before DiffEditorWidget model got reset' 오류를 낸다.
  // 모델은 남겨 두게(keepCurrent*) 하고 편집기가 지워진 뒤에 직접 지운다
  const modelsRef = useRef<{ dispose: () => void }[]>([]);
  useEffect(() => () => {
    const models = modelsRef.current;
    setTimeout(() => models.forEach((model) => model.dispose()), 0);
  }, []);
  const mount: DiffOnMount = (editor, monaco) => {
    const model = editor.getModel();
    if (model) modelsRef.current = [model.original, model.modified];
    onMount?.(editor, monaco);
  };
  return (
    <div className={className} role="region" aria-label={label}>
      <DiffEditor
        className={MONACO_CONTAINER_CLASS}
        original={original}
        modified={modified}
        language={viewerLanguage(language)}
        theme={dark ? 'vs-dark' : 'vs'}
        onMount={mount}
        keepCurrentOriginalModel
        keepCurrentModifiedModel
        options={{ readOnly: !editable, originalEditable: editable, minimap: { enabled: false }, scrollbar: EDITOR_SCROLLBAR, scrollBeyondLastLine: false, automaticLayout: true, fontSize: 13, renderSideBySide: true }}
      />
    </div>
  );
}
