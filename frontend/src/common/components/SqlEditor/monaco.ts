import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/editor/editor.api';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import 'monaco-editor/languages/definitions/sql/register';
// editor.api 에는 편집 기능(찾기 / 바꾸기, 주석, 여러 커서 등)이 없어 필요한 기능만 등록한다(editor.main 은 모든 언어를 넣어 무겁다)
import 'monaco-editor/features/find/register';
import 'monaco-editor/features/clipboard/register';
import 'monaco-editor/features/contextmenu/register';
import 'monaco-editor/features/comment/register';
import 'monaco-editor/features/linesOperations/register';
import 'monaco-editor/features/multicursor/register';
import 'monaco-editor/features/wordHighlighter/register';
import 'monaco-editor/features/folding/register';
import 'monaco-editor/features/bracketMatching/register';
import 'monaco-editor/features/cursorUndo/register';
import 'monaco-editor/features/wordOperations/register';
import 'monaco-editor/features/indentation/register';
import 'monaco-editor/features/smartSelect/register';
import 'monaco-editor/features/hover/register';
import 'monaco-editor/features/suggest/register';
// features/suggest 는 인라인 제안만 등록한다. 자동완성 목록(Ctrl+Space, 입력 중 제안)은 suggestController 가 있어야 뜬다
import 'monaco-editor/editor/contrib/suggest/browser/suggestController';
import 'monaco-editor/features/caretOperations/register';
import 'monaco-editor/features/dnd/register';
import 'monaco-editor/features/format/register';
import 'monaco-editor/features/links/register';
import 'monaco-editor/features/gotoLine/register';
import 'monaco-editor/features/quickCommand/register';
// 파일 보기(설정 / 내보내기 파일)용
import 'monaco-editor/languages/definitions/xml/register';
// AI 프롬프트(관리자 > AI 설정) 편집용
import 'monaco-editor/languages/definitions/markdown/register';
// 사용자 템플릿(JEXL, DB 설정 / 텍스트 변환) 편집용
import './jexlTemplate';

// Monaco 를 CDN 이 아닌 이 앱의 번들에서 쓴다(폐쇄망 / war 배포)
declare global {
  interface Window {
    MonacoEnvironment?: { getWorker: (workerId: string, label: string) => Worker };
  }
}

window.MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
};

loader.config({ monaco });

export { monaco };
