import { describe, expect, it } from 'vitest';
import { RUN_STATUS_TONES, statusCell, statusTone, TRIGGER_STATE_TONES } from '@/common/components/grid/status';

describe('grid 상태 열 배경색', () => {
  it('값(대소문자 무시)으로 색 이름을 고르고, 없는 값은 fallback', () => {
    expect(statusTone('normal', TRIGGER_STATE_TONES)).toBe('good');
    expect(statusTone('PAUSED', TRIGGER_STATE_TONES)).toBe('warning');
    expect(statusTone('fail', RUN_STATUS_TONES)).toBe('critical');
    expect(statusTone('??', RUN_STATUS_TONES, 'neutral')).toBe('neutral');
    expect(statusTone('??', RUN_STATUS_TONES)).toBeUndefined();
    expect(statusTone('', RUN_STATUS_TONES, 'neutral')).toBeUndefined();
  });

  it('cellClassName 은 칸 값에 맞는 grid 색 class 를 돌려준다', () => {
    const cell = statusCell({ 성공: 'good', 실패: 'critical' });
    expect(cell({ item: { resultText: '실패' }, field: { name: 'resultText' } })).toBe('dg-danger');
    expect(cell({ item: { resultText: '성공' }, field: { name: 'resultText' } })).toBe('dg-success');
    expect(cell({ item: { resultText: '모름' }, field: { name: 'resultText' } })).toBe('');
    expect(cell({ item: {}, field: {} })).toBe('');
  });
});
