import { describe, expect, it } from 'vitest';
import {
  addDays,
  barPercent,
  parseDataBackup,
  parseMigSource,
  parseMigTarget,
  parseTaskJob,
  statDay,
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

  it('막대 길이', () => {
    expect(barPercent(5, 10)).toBe(50);
    expect(barPercent(0, 0)).toBe(0);
    expect(barPercent(1, 1000)).toBe(1);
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
