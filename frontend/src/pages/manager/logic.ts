import type { SqlStat } from './apis';
import { t } from '@/common/i18n';

/* 매니저 화면에서 쓰는 순수 함수(테스트 대상) */

/** 통계 행의 날짜(yyyy-MM-dd). 서버가 viewDt 를 주지 않아 startTime 에서 꺼낸다 */
export function statDay(stat: SqlStat): string {
  const value = String(stat.startTime ?? '');
  const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const pad = (n: number | null | undefined) => String(n ?? 0).padStart(2, '0');
  return `${pad(stat.sMm)}-${pad(stat.sDd)}`;
}

/** 'yyyy-MM-dd' 에 일 수를 더한다 */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** 기간 검증: 둘 다 날짜이고 시작이 끝보다 늦지 않아야 한다 */
export function validPeriod(from: string, to: string): string | null {
  const pattern = /^\d{4}-\d{2}-\d{2}$/;
  if (!pattern.test(from) || !pattern.test(to)) return t('기간을 yyyy-MM-dd 로 입력하세요.');
  if (from > to) return t('시작일이 종료일보다 늦습니다.');
  return null;
}

/** JSON 문자열을 객체로(틀리면 기본값) */
export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === 'object' ? { ...fallback, ...(parsed as object) } as T : fallback;
  } catch {
    return fallback;
  }
}

/** Quartz cron(초 분 시 일 월 요일 [년]) 형식 대충 검사: 6~7 칸 */
export function validCron(value: string): string | null {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return t('실행 주기(cron)를 입력하세요.');
  if (parts.length < 6 || parts.length > 7) return t('초 분 시 일 월 요일 [년] 6~7 칸으로 입력하세요. 예: 0 0 3 * * ?');
  if (parts.some((part) => !/^[\d*?/,LW#A-Z-]+$/i.test(part))) return t('cron 에 쓸 수 없는 문자가 있습니다.');
  return null;
}

/* ---------- 백업 / Task Job jobData ---------- */

export interface DataBackupData {
  charset: string;
  exportType: 'json' | 'csv' | 'xml' | 'sql';
  schema: string;
  isAllData: boolean;
  exportItems: { name: string }[];
}

export interface DdlBackupData {
  charset: string;
  exportItems: { name: string; contentid: string }[];
}

export interface TaskJobData {
  continueOnError: boolean;
  mappedTaskList: { taskId: string; taskName: string }[];
}

export const DATA_EXPORT_TYPES: { value: DataBackupData['exportType']; label: string }[] = [
  { value: 'json', label: 'JSON' },
  { value: 'csv', label: 'CSV' },
  { value: 'xml', label: 'XML' },
  { value: 'sql', label: 'Insert Query' },
];

export function parseDataBackup(value: string | null | undefined): DataBackupData {
  const data = parseJson<DataBackupData>(value, { charset: 'utf-8', exportType: 'json', schema: '', isAllData: false, exportItems: [] });
  return { ...data, isAllData: data.isAllData === true || String(data.isAllData) === 'true', exportItems: Array.isArray(data.exportItems) ? data.exportItems : [] };
}

export function parseDdlBackup(value: string | null | undefined): DdlBackupData {
  const data = parseJson<DdlBackupData>(value, { charset: 'utf-8', exportItems: [] });
  return { ...data, exportItems: Array.isArray(data.exportItems) ? data.exportItems : [] };
}

export function parseTaskJob(value: string | null | undefined): TaskJobData {
  const data = parseJson<TaskJobData>(value, { continueOnError: true, mappedTaskList: [] });
  return {
    continueOnError: String(data.continueOnError) !== 'false',
    mappedTaskList: Array.isArray(data.mappedTaskList) ? data.mappedTaskList : [],
  };
}

/* ---------- 데이터 Mig Task 설정 ---------- */

export interface MigSourceConfig {
  sourceType: 'table' | 'sql';
  /** 테이블 이름 또는 sql */
  source: string;
  readType: 'page' | 'cursor';
  pageSize: number;
  sortColumns: { name: string }[];
  readParameter: { key: string; value: string }[];
}

export interface MigTargetConfig {
  writeType: 'table';
  target: string;
  transferType: string;
  commitCount: number;
  errorIgnore: boolean;
  tableRowKey: { name: string }[];
}

/**
 * Task 를 실행할 수 없는 이유(기존 sqlTaskMgmt.jsp / dataMigTaskMgmt.jsp 의 execute).
 * DB 연결이 사용 중지 / 삭제 상태면 실행하지 않는다. 실행할 수 있으면 undefined
 */
export function taskExecuteBlock(task: { dbUseYn?: string | null; sourceUseYn?: string | null; targetUseYn?: string | null }): string | undefined {
  if (task.dbUseYn === 'N') return t('사용할 수 없는 연결 정보입니다.');
  if (task.sourceUseYn === 'N') return t('[{0}] 사용할 수 없는 연결 정보입니다.', t('원본'));
  if (task.targetUseYn === 'N') return t('[{0}] 사용할 수 없는 연결 정보입니다.', t('대상'));
  return undefined;
}

export function parseMigSource(value: string | null | undefined): MigSourceConfig {
  const data = parseJson<MigSourceConfig>(value, { sourceType: 'table', source: '', readType: 'page', pageSize: 1000, sortColumns: [], readParameter: [] });
  return {
    ...data,
    pageSize: Number(data.pageSize) || 1000,
    sortColumns: Array.isArray(data.sortColumns) ? data.sortColumns : [],
    readParameter: Array.isArray(data.readParameter) ? data.readParameter : [],
  };
}

export function parseMigTarget(value: string | null | undefined): MigTargetConfig {
  const data = parseJson<MigTargetConfig>(value, { writeType: 'table', target: '', transferType: '2', commitCount: 1000, errorIgnore: false, tableRowKey: [] });
  return {
    ...data,
    commitCount: Number(data.commitCount) || 1000,
    errorIgnore: data.errorIgnore === true || String(data.errorIgnore) === 'true',
    tableRowKey: Array.isArray(data.tableRowKey) ? data.tableRowKey : [],
  };
}

/** 'a, b ,c' → [{name:'a'},...] */
export function toNameList(value: string): { name: string }[] {
  return value.split(',').map((name) => name.trim()).filter(Boolean).map((name) => ({ name }));
}

export function fromNameList(list: { name: string }[] | null | undefined): string {
  return (list ?? []).map((item) => item.name).join(', ');
}
