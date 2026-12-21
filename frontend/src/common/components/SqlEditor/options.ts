import type { editor } from 'monaco-editor';

/** 편집기 스크롤 막대(기본 14px → 화면 전체의 얇은 스크롤 막대와 맞춘다) */
export const EDITOR_SCROLLBAR: editor.IEditorScrollbarOptions = {
  verticalScrollbarSize: 10,
  horizontalScrollbarSize: 10,
  useShadows: false,
};
