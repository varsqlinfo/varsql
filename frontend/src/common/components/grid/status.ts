/*
 * 목록 grid 의 상태 열(상태 / 사용 / 승인 / 결과 ...)을 배경색으로 구분한다.
 * @daracl/grid 의 필드 옵션 cellClassName 에 grid 가 제공하는 색 class(dg-success, dg-warning, dg-danger, dg-info, dg-secondary)를 돌려준다.
 * 배경 / 글자색, 마우스를 올렸을 때와 선택했을 때의 색, 테마, Excel / PDF 내보내기의 셀 배경은 grid 가 처리한다.
 * 색만으로 알리지 않도록 칸에는 언제나 글자(사용 중, 실패 ...)가 함께 있다.
 * good 정상, info 진행 / 완료, warning 대기 / 멈춤, serious 막힘 / 취소, critical 실패 / 차단, neutral 꺼짐 / 없음
 */
export type StatusTone = 'good' | 'info' | 'warning' | 'serious' | 'critical' | 'neutral';

type CellInfo = { item?: Record<string, unknown>; field?: { name?: string } };

/** 색 이름 → grid 의 색 class */
export const GRID_STATUS_CLASS: Record<StatusTone, string> = {
  good: 'dg-success',
  info: 'dg-info',
  warning: 'dg-warning',
  serious: 'dg-warning',
  critical: 'dg-danger',
  neutral: 'dg-secondary',
};

/** 값(대소문자 무시) → 색 이름. 표에 없는 값은 fallback(없으면 색 없음) */
export function statusTone(value: unknown, tones: Record<string, StatusTone>, fallback?: StatusTone): StatusTone | undefined {
  const key = String(value ?? '').trim().toUpperCase();
  if (!key) return undefined;
  const found = Object.entries(tones).find(([name]) => name.toUpperCase() === key);
  return found ? found[1] : fallback;
}

/** grid 필드의 cellClassName 으로 쓴다: { name: 'status', ..., cellClassName: statusCell({ 성공: 'good', 실패: 'critical' }) } */
export function statusCell(tones: Record<string, StatusTone>, fallback?: StatusTone) {
  return (info: CellInfo): string => {
    const name = info?.field?.name;
    const tone = name ? statusTone(info?.item?.[name], tones, fallback) : undefined;
    return tone ? GRID_STATUS_CLASS[tone] : '';
  };
}

/** Quartz trigger 상태 */
export const TRIGGER_STATE_TONES: Record<string, StatusTone> = {
  NORMAL: 'good',
  PAUSED: 'warning',
  BLOCKED: 'serious',
  ERROR: 'critical',
  COMPLETE: 'info',
  NONE: 'neutral',
};

/** 백업 / Task 실행 이력 상태 */
export const RUN_STATUS_TONES: Record<string, StatusTone> = {
  SUCCESS: 'good',
  COMPLETE: 'good',
  COMPLETED: 'good',
  NORMAL: 'good',
  RUNNING: 'info',
  RUN: 'info',
  START: 'info',
  READY: 'warning',
  WAIT: 'warning',
  CANCEL: 'serious',
  STOP: 'serious',
  FAIL: 'critical',
  FAILED: 'critical',
  ERROR: 'critical',
};
