import type { TemplateResult } from '@/common/utils/template';
import { t } from '@/common/i18n';
import { isLegacyTemplate } from '@/common/utils/template';
import { createUid } from '@/common/utils/uid';
import { runUserTemplate } from './userTemplates';

/**
 * DB 설정 > 코드 생성 설정(설정 키 main.contextmenu.serviceobject) 편집 모델.
 * 저장 형식은 기존 화면과 같다: [{ name, templateInfos: [{ name, viewMode, main }] }]
 * 화면에서 모르는 속성은 extra 에 두었다가 저장할 때 그대로 돌려준다.
 */
export interface TemplateItem {
  id: string;
  name: string;
  /** editor: 편집기에 넣기, dialog: 결과 창 */
  viewMode: string;
  main: string;
  extra: Record<string, unknown>;
}

export interface TemplateGroup {
  id: string;
  name: string;
  templateInfos: TemplateItem[];
  extra: Record<string, unknown>;
}

export type ParseResult = { ok: true; groups: TemplateGroup[] } | { ok: false; error: string };

/** 템플릿 확인용 예제 테이블(기존 화면의 defaultTableColumnInfo, javaType 도우미용 typeCode 추가) */
export const SAMPLE_TABLE_INFO = {
  table: { name: 'test_table', remarks: 'test table' },
  columns: [
    { no: 0, name: 'test_id', dataType: 'STRING', typeName: 'VARCHAR', typeCode: 12, typeAndLength: 'VARCHAR(32)', length: 32, nullable: 'N', comment: '', constraints: 'PK', autoincrement: null, defaultVal: '' },
    { no: 0, name: 'link_id', dataType: 'STRING', typeName: 'VARCHAR', typeCode: 12, typeAndLength: 'VARCHAR(32)', length: 32, nullable: 'N', comment: '', constraints: 'PK', autoincrement: null, defaultVal: '' },
    { no: 0, name: 'open_type', dataType: 'CHAR', typeName: 'CHAR', typeCode: 1, typeAndLength: 'CHAR(1)', length: 1, nullable: 'Y', comment: '', constraints: '', autoincrement: null, defaultVal: '' },
    { no: 0, name: 'open_option', dataType: 'STRING', typeName: 'VARCHAR', typeCode: 12, typeAndLength: 'VARCHAR(1000)', length: 1000, nullable: 'Y', comment: '', constraints: '', autoincrement: null, defaultVal: '' },
    { no: 0, name: 'img_src', dataType: 'STRING', typeName: 'VARCHAR', typeCode: 12, typeAndLength: 'VARCHAR(500)', length: 500, nullable: 'Y', comment: '', constraints: '', autoincrement: null, defaultVal: '' },
    { no: 0, name: 'sort_order', dataType: 'NUMERIC', typeName: 'NUMERIC', typeCode: 2, typeAndLength: 'NUMERIC(6)', length: 6, nullable: 'Y', comment: '', constraints: '', autoincrement: null, defaultVal: '' },
    { no: 0, name: 'reg_id', dataType: 'STRING', typeName: 'VARCHAR', typeCode: 12, typeAndLength: 'VARCHAR(50)', length: 50, nullable: 'N', comment: '', constraints: '', autoincrement: null, defaultVal: '' },
    { no: 0, name: 'reg_dt', dataType: 'TIMESTAMP', typeName: 'TIMESTAMP', typeCode: 93, typeAndLength: 'TIMESTAMP', length: 19, nullable: 'N', comment: '', constraints: '', autoincrement: null, defaultVal: 'CURRENT_TIMESTAMP' },
  ],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function rest(value: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
}

/** 설정 값(JSON 문자열) → 편집 모델. 빈 값은 빈 목록, 배열이 아니면 오류(기존 화면도 복구를 물었다) */
export function parseContextMenuSettings(value: string): ParseResult {
  if (!value.trim()) return { ok: true, groups: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return { ok: false, error: t('JSON 형식이 아닙니다.') };
  }
  if (!Array.isArray(parsed)) return { ok: false, error: t('메뉴 목록(배열) 형식이 아닙니다.') };

  const groups = parsed.filter(isRecord).map((group): TemplateGroup => ({
    id: createUid(),
    name: String(group.name ?? ''),
    templateInfos: (Array.isArray(group.templateInfos) ? group.templateInfos : []).filter(isRecord).map((item): TemplateItem => ({
      id: createUid(),
      name: String(item.name ?? ''),
      viewMode: item.viewMode === 'dialog' ? 'dialog' : 'editor',
      main: typeof item.main === 'string' ? item.main : '',
      extra: rest(item, ['name', 'viewMode', 'main']),
    })),
    extra: rest(group, ['name', 'templateInfos']),
  }));
  return { ok: true, groups };
}

/** 편집 모델 → 저장 값(기존 형식) */
export function toContextMenuValue(groups: TemplateGroup[]): unknown[] {
  return groups.map((group) => ({
    ...group.extra,
    name: group.name,
    templateInfos: group.templateInfos.map((item) => ({ ...item.extra, name: item.name, viewMode: item.viewMode, main: item.main })),
  }));
}

export function newGroup(name = ''): TemplateGroup {
  return { id: createUid(), name, templateInfos: [], extra: {} };
}

export function newTemplate(): TemplateItem {
  return { id: createUid(), name: 'sub-menu', viewMode: 'editor', main: '', extra: {} };
}

/** 예제 테이블로 템플릿 실행(서버, JEXL) */
export function previewTemplate(conuid: string, main: string): Promise<TemplateResult> {
  return runUserTemplate(conuid, main, SAMPLE_TABLE_INFO);
}

/** 예전 Handlebars 템플릿이 있는지 */
export function hasLegacyTemplate(groups: TemplateGroup[]): boolean {
  return groups.some((group) => group.templateInfos.some((item) => isLegacyTemplate(item.main)));
}

export interface ValidationError {
  groupId: string;
  templateId?: string;
  message: string;
}

/**
 * 저장 전 확인: 메뉴 / 하위 메뉴 이름, 템플릿 실행 오류(기존 getSaveItem). 첫 오류를 돌려준다.
 * preview : 템플릿 실행(예제 테이블). 이름 확인이 끝난 뒤 템플릿을 한꺼번에 실행한다
 */
export async function validateContextMenu(groups: TemplateGroup[], preview: (main: string) => Promise<TemplateResult>): Promise<ValidationError | null> {
  for (const group of groups) {
    if (!group.name.trim()) return { groupId: group.id, message: t('메뉴 이름을 입력하세요.') };
    for (const item of group.templateInfos) {
      if (!item.name.trim()) return { groupId: group.id, templateId: item.id, message: t('{0} : 하위 메뉴 이름을 입력하세요.', group.name) };
    }
  }
  const items = groups.flatMap((group) => group.templateInfos.map((item) => ({ group, item })));
  const results = await Promise.all(items.map(({ item }) => preview(item.main)));
  const index = results.findIndex((result) => !result.ok);
  if (index < 0) return null;
  const { group, item } = items[index];
  const failed = results[index] as { ok: false; error: string };
  return { groupId: group.id, templateId: item.id, message: t('{0} > {1} : 템플릿 오류 - {2}', group.name, item.name, failed.error) };
}

/** 배열 안에서 한 칸 옮긴다. 범위를 벗어나면 그대로 */
export function moveItem<T>(list: T[], index: number, offset: number): T[] {
  const target = index + offset;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

/** list 의 fromId 항목을 toId 항목의 앞(prev) · 뒤(next)로 옮긴다. 옮길 수 없으면 null */
function reorderById<T extends { id: string }>(list: T[], fromId: string, toId: string, position: 'prev' | 'next'): T[] | null {
  const from = list.findIndex((item) => item.id === fromId);
  if (from < 0 || fromId === toId || !list.some((item) => item.id === toId)) return null;
  const next = [...list];
  const [item] = next.splice(from, 1);
  const to = next.findIndex((entry) => entry.id === toId);
  next.splice(position === 'prev' ? to : to + 1, 0, item);
  return next.every((entry, index) => entry === list[index]) ? null : next;
}

/**
 * 메뉴 트리에서 끌어 놓기. 같은 단계 · 같은 메뉴 안에서 순서만 바꾼다
 * (메뉴는 메뉴끼리, 하위 메뉴는 자기 메뉴 안에서만. 다른 메뉴로는 옮기지 않는다).
 * 옮길 수 없는 위치면 null.
 */
export function moveMenuNode(
  groups: TemplateGroup[],
  drag: { groupId: string; templateId?: string },
  drop: { groupId: string; templateId?: string },
  position: 'prev' | 'next' | 'child',
): TemplateGroup[] | null {
  if (position === 'child') return null;
  if (!drag.templateId) {
    return drop.templateId ? null : reorderById(groups, drag.groupId, drop.groupId, position);
  }
  if (!drop.templateId || drop.groupId !== drag.groupId) return null;
  const group = groups.find((item) => item.id === drag.groupId);
  const moved = group && reorderById(group.templateInfos, drag.templateId, drop.templateId, position);
  return moved ? groups.map((item) => (item === group ? { ...item, templateInfos: moved } : item)) : null;
}
