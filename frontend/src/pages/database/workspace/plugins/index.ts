/**
 * SQL 작업 화면의 플러그인 패널(도구 > 컴포넌트보기에서 여는 것).
 * 모듈마다 폴더를 두고, 패널 등록(이름 / 제목)은 layoutStorage 의 PLUGIN_PANELS 와 index.tsx 의 패널 목록에서 한다.
 */
export { DbBoardPanel } from './board/DbBoardPanel';
export { GlossaryPanel } from './glossary/GlossaryPanel';
export { HistoryPanel } from './history/HistoryPanel';
