import type { editor } from 'monaco-editor';

/** 편집기 스크롤 막대(기본 14px → 화면 전체의 얇은 스크롤 막대와 맞춘다) */
export const EDITOR_SCROLLBAR: editor.IEditorScrollbarOptions = {
  verticalScrollbarSize: 10,
  horizontalScrollbarSize: 10,
  useShadows: false,
};

/**
 * Monaco 를 담는 요소에 주는 class.
 * 편집기 우클릭 메뉴는 이 요소 안의 섀도 DOM 에 뜨는데, Monaco 의 테마 색 변수(--vscode-menu-background 등)는
 * .monaco-editor / .monaco-component 에만 정의된다. 이 class 가 없으면 메뉴가 변수를 물려받지 못해 바탕이 투명해진다.
 */
export const MONACO_CONTAINER_CLASS = 'monaco-component';
