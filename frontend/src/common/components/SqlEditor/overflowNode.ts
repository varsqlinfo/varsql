/**
 * Monaco 편집기의 자동완성 · 도움말 창을 넣는 곳(overflowWidgetsDomNode).
 * 기본 위치는 편집기 안이라, 편집기가 놓인 패널의 쌓임 순서를 따라가 상단 헤더 · 패널 경계선 · 옆 패널의 제목 줄에 가려진다.
 * body 바로 아래에 두고 그것들보다 위에 올린다. 편집기끼리 함께 쓴다(창은 한 번에 하나만 열린다).
 * 클래스 monaco-editor 는 Monaco 의 색 변수와 창 스타일이 걸리는 자리라서 붙인다.
 */
let node: HTMLElement | null = null;

export function monacoOverflowNode(): HTMLElement {
  if (!node || !node.isConnected) {
    node = document.createElement('div');
    node.className = 'monaco-editor varsql-monaco-overflow';
    document.body.appendChild(node);
  }
  return node;
}
