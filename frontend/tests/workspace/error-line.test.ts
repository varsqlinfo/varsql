import { describe, expect, it, vi } from 'vitest';

// Monaco 는 테스트 환경에서 불필요하므로 대체한다
vi.mock('@/common/components/SqlEditor/monaco', () => ({ monaco: {} }));
vi.mock('@monaco-editor/react', () => ({ default: () => null }));

const { errorLineOf } = await import('@/pages/database/workspace/panels/SqlEditorPanel');

describe('errorLineOf', () => {
  it('전체 실행이면 문장 순번을 그 문장의 시작 줄로 바꾼다', () => {
    expect(errorLineOf({ sql: 'update t set a = 1;\nselect * from x', startLine: 1 }, 1)).toBe(2);
  });

  it('선택 실행이면 선택 시작 줄만큼 더한다', () => {
    expect(errorLineOf({ sql: '\nselect 1;\n\nselect 2', startLine: 5 }, 1)).toBe(8);
  });

  it('범위를 벗어난 순번은 undefined', () => {
    expect(errorLineOf({ sql: 'select 1', startLine: 1 }, 3)).toBeUndefined();
  });
});
