import { describe, expect, it } from 'vitest';
import {
  addDays,
  parseDataBackup,
  parseMigSource,
  parseMigTarget,
  parseTaskJob,
  statDay,
  taskExecuteBlock,
  toNameList,
  validCron,
  validPeriod,
} from '@/pages/manager/logic';

describe('통계 도우미', () => {
  it('startTime 에서 날짜를 꺼내고 없으면 월-일', () => {
    expect(statDay({ startTime: '2026-12-20 11:26:40', yCol: 4 })).toBe('2026-12-20');
    expect(statDay({ sMm: 3, sDd: 7 })).toBe('03-07');
  });

  it('날짜 더하기와 기간 검사', () => {
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(validPeriod('2026-12-01', '2026-12-20')).toBeNull();
    expect(validPeriod('2026-12-21', '2026-12-20')).toContain('늦습니다');
    expect(validPeriod('2026/12/01', '2026-12-20')).toContain('yyyy-MM-dd');
  });
});

describe('cron 검사', () => {
  it('6~7 칸 Quartz 형식만 받는다', () => {
    expect(validCron('0 0 3 * * ?')).toBeNull();
    expect(validCron('0 0/5 * * * ? 2027')).toBeNull();
    expect(validCron('')).toContain('입력');
    expect(validCron('* * * * *')).toContain('6~7');
    expect(validCron('0 0 3 * * ; rm')).not.toBeNull();
  });
});

describe('jobData / Task 설정 읽기', () => {
  it('데이터 백업 기본값과 문자열 boolean', () => {
    expect(parseDataBackup(null)).toEqual({ charset: 'utf-8', exportType: 'json', schema: '', isAllData: false, exportItems: [] });
    expect(parseDataBackup('{"isAllData":"true","schema":"PUBLIC"}')).toMatchObject({ isAllData: true, schema: 'PUBLIC' });
    expect(parseDataBackup('not json').exportItems).toEqual([]);
  });

  it('Task Job 의 continueOnError 는 기본 true', () => {
    expect(parseTaskJob(null).continueOnError).toBe(true);
    expect(parseTaskJob('{"continueOnError":"false","mappedTaskList":[{"taskId":"T1","taskName":"a"}]}')).toEqual({ continueOnError: false, mappedTaskList: [{ taskId: 'T1', taskName: 'a' }] });
  });

  it('Mig 원본 / 대상 기본값', () => {
    expect(parseMigSource(null)).toMatchObject({ sourceType: 'table', readType: 'page', pageSize: 1000 });
    expect(parseMigTarget('{"commitCount":"500","errorIgnore":"true"}')).toMatchObject({ commitCount: 500, errorIgnore: true, transferType: '2' });
    expect(toNameList(' a, ,b ')).toEqual([{ name: 'a' }, { name: 'b' }]);
  });
});

describe('Task 실행 차단(기존 화면: DB 연결이 사용 중지면 실행하지 않는다)', () => {
  it('SQL Task: DB 연결 상태가 N 이면 막는다', () => {
    expect(taskExecuteBlock({ dbUseYn: 'N' })).toBe('사용할 수 없는 연결 정보입니다.');
    expect(taskExecuteBlock({ dbUseYn: 'Y' })).toBeUndefined();
    expect(taskExecuteBlock({})).toBeUndefined();
  });

  it('데이터 Mig Task: 원본 / 대상 중 막힌 쪽을 알려 준다', () => {
    expect(taskExecuteBlock({ sourceUseYn: 'N', targetUseYn: 'Y' })).toBe('[원본] 사용할 수 없는 연결 정보입니다.');
    expect(taskExecuteBlock({ sourceUseYn: 'Y', targetUseYn: 'N' })).toBe('[대상] 사용할 수 없는 연결 정보입니다.');
    expect(taskExecuteBlock({ sourceUseYn: 'Y', targetUseYn: 'Y' })).toBeUndefined();
  });
});
