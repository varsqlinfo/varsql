import type { TemplateResult } from '@/common/utils/template';
import { isLegacyTemplate, LEGACY_TEMPLATE_MESSAGE } from '@/common/utils/template';
import { renderTemplate } from '../apis/tools';

/** 객체 메뉴 사용자 템플릿 하나(설정 main.contextmenu.serviceobject 의 templateInfo) */
export interface UserTemplate {
  name: string;
  /** editor: 편집기에 넣기, 그 밖(dialog): 결과 창(복사) */
  viewMode: string;
  main: string;
}

export interface UserTemplateGroup {
  name: string;
  templates: UserTemplate[];
}

/** 설정 값(JSON 문자열) → 그룹 목록. 배열 또는 { items: [] } 를 받는다. 형식이 틀리면 빈 목록 */
export function parseUserTemplates(value: string): UserTemplateGroup[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return [];
  }
  const list = Array.isArray(parsed) ? parsed : (parsed as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) return [];
  return list
    .filter((group): group is Record<string, unknown> => !!group && typeof group === 'object')
    .map((group) => ({
      name: String(group.name ?? ''),
      templates: (Array.isArray(group.templateInfos) ? group.templateInfos : [])
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object' && typeof item.main === 'string')
        .map((item) => ({ name: String(item.name ?? ''), viewMode: String(item.viewMode ?? 'editor'), main: String(item.main) })),
    }))
    .filter((group) => group.name && group.templates.length > 0);
}

/**
 * 사용자 템플릿 실행(서버, JEXL). 예전 Handlebars 템플릿은 실행하지 않고 안내 메시지를 돌려준다.
 * trim : 결과 앞뒤 공백을 지운다
 */
export async function runUserTemplate(conuid: string, template: string, data: Record<string, unknown>, trim = true): Promise<TemplateResult> {
  if (isLegacyTemplate(template)) return { ok: false, error: LEGACY_TEMPLATE_MESSAGE };
  try {
    return { ok: true, value: await renderTemplate(conuid, template, data, trim) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** 템플릿 실행: table(name, remarks), columns(컬럼 목록: name, typeName, typeCode, constraints, comment …) */
export function generateFromTemplate(conuid: string, template: UserTemplate, table: { name: string; remarks?: string }, columns: unknown[]): Promise<TemplateResult> {
  return runUserTemplate(conuid, template.main, { table, columns });
}
