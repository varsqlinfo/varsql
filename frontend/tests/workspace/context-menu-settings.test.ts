/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
import { describe, expect, it, vi } from 'vitest';
import { renderTemplate } from '@/pages/database/workspace/apis/tools';
import {
  hasLegacyTemplate,
  moveItem,
  newGroup,
  newTemplate,
  parseContextMenuSettings,
  previewTemplate,
  toContextMenuValue,
  validateContextMenu,
} from '@/pages/database/workspace/tools/contextMenuSettings';
import { parseUserTemplates } from '@/pages/database/workspace/tools/userTemplates';
// 기본 설정 원본(varsql-core)
import xml from '../../../backend/varsql-core/src/main/resources/preferences/contextmenu/contextMenu.xml?raw';

// 템플릿 실행은 서버(JEXL). 실행 결과는 varsql-core UserTemplateFactoryTest 가 확인한다
vi.mock('@/pages/database/workspace/apis/tools', () => ({
  renderTemplate: vi.fn(),
}));
const render = vi.mocked(renderTemplate);

const SAVED = JSON.stringify([
  {
    name: 'Java',
    custom: 'keep-me',
    templateInfos: [
      { name: 'VO', viewMode: 'dialog', main: 'class {{camelCase table.name}} {}', extra: 1 },
      { name: 'cols', viewMode: 'editor', main: '{{#each columns}}{{name}} {{/each}}' },
    ],
  },
  { name: 'SQL', templateInfos: [] },
]);

describe('DB 설정 > 코드 생성 설정', () => {
  it('저장 값을 읽고 같은 형식으로 돌려준다(모르는 속성 유지)', () => {
    const parsed = parseContextMenuSettings(SAVED);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.groups.map((g) => g.name)).toEqual(['Java', 'SQL']);
    expect(parsed.groups[0].templateInfos[0].viewMode).toBe('dialog');
    expect(toContextMenuValue(parsed.groups)).toEqual(JSON.parse(SAVED));
  });

  it('빈 값은 빈 목록, 배열이 아니거나 JSON 이 아니면 오류', () => {
    expect(parseContextMenuSettings('')).toEqual({ ok: true, groups: [] });
    expect(parseContextMenuSettings('{"a":1}').ok).toBe(false);
    expect(parseContextMenuSettings('{broken').ok).toBe(false);
  });

  it('예제 테이블(test_table)로 서버에서 실행하고, 오류는 메시지로', async () => {
    render.mockResolvedValueOnce('test_table');
    expect(await previewTemplate('C1', '${table.name}')).toEqual({ ok: true, value: 'test_table' });
    const [conuid, template, data, trim] = render.mock.calls[0];
    expect([conuid, template, trim]).toEqual(['C1', '${table.name}', true]);
    expect((data as { table: { name: string }; columns: unknown[] }).table.name).toBe('test_table');
    expect((data as { columns: unknown[] }).columns).toHaveLength(8);
    render.mockRejectedValueOnce(new Error('문법 오류'));
    expect(await previewTemplate('C1', '${h:camelCase(}')).toEqual({ ok: false, error: '문법 오류' });
  });

  it('저장 전 확인: 이름 누락과 템플릿 오류 항목을 찾는다', async () => {
    const preview = async (main: string) => (main.includes('bad') ? { ok: false as const, error: '실행 오류' } : { ok: true as const, value: main });
    const group = { ...newGroup('메뉴'), templateInfos: [{ ...newTemplate(), name: 'a', main: '${table.name}' }, { ...newTemplate(), name: 'b', main: '${bad(}' }] };
    expect(await validateContextMenu([group], preview)).toMatchObject({ groupId: group.id, templateId: group.templateInfos[1].id, message: '메뉴 > b : 템플릿 오류 - 실행 오류' });
    expect((await validateContextMenu([newGroup('')], preview))?.message).toContain('메뉴 이름');
    const fixed = { ...group, templateInfos: [group.templateInfos[0]] };
    expect(await validateContextMenu([fixed], preview)).toBeNull();
  });

  it('예전 Handlebars 템플릿이 있으면 알린다', () => {
    const parsed = parseContextMenuSettings(SAVED);
    expect(parsed.ok && hasLegacyTemplate(parsed.groups)).toBe(true);
    expect(hasLegacyTemplate([{ ...newGroup('a'), templateInfos: [{ ...newTemplate(), main: '${table.name}' }] }])).toBe(false);
  });

  it('저장한 값은 객체 메뉴(parseUserTemplates)가 그대로 읽는다', () => {
    const group = { ...newGroup('내 메뉴'), templateInfos: [{ ...newTemplate(), name: 'list', viewMode: 'dialog', main: '{{table.name}}' }] };
    const menus = parseUserTemplates(JSON.stringify(toContextMenuValue([group])));
    expect(menus).toEqual([{ name: '내 메뉴', templates: [{ name: 'list', viewMode: 'dialog', main: '{{table.name}}' }] }]);
  });

  it('위 / 아래 이동은 범위 밖이면 그대로', () => {
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveItem([1, 2, 3], 2, -1)).toEqual([1, 3, 2]);
    const list = [1, 2];
    expect(moveItem(list, 0, -1)).toBe(list);
    expect(moveItem(list, 1, 1)).toBe(list);
  });

  it('기본 템플릿(contextMenu.xml)은 예전 형식이 아니다', () => {
    const mains = [...xml.matchAll(/<main>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/main>/g)].map((match) => match[1]);
    expect(mains.length).toBe(12);
    const groups = [{ ...newGroup('기본'), templateInfos: mains.map((main) => ({ ...newTemplate(), main })) }];
    expect(hasLegacyTemplate(groups)).toBe(false);
  });
});

describe('메뉴 트리 끌어 놓기(moveMenuNode)', async () => {
  const { moveMenuNode } = await import('@/pages/database/workspace/tools/contextMenuSettings');
  const tpl = (id: string) => ({ id, name: id, viewMode: 'editor', main: '' });
  const groups = [
    { id: 'A', name: 'A', templateInfos: [tpl('a1'), tpl('a2'), tpl('a3')] },
    { id: 'B', name: 'B', templateInfos: [tpl('b1')] },
    { id: 'C', name: 'C', templateInfos: [] },
  ] as Parameters<typeof moveMenuNode>[0];
  const names = (list: typeof groups | null) => list?.map((g) => [g.id, ...g.templateInfos.map((item) => item.id)].join(' '));

  it('메뉴는 메뉴끼리 앞 · 뒤로 옮긴다', () => {
    expect(names(moveMenuNode(groups, { groupId: 'C' }, { groupId: 'A' }, 'prev'))).toEqual(['C', 'A a1 a2 a3', 'B b1']);
    expect(names(moveMenuNode(groups, { groupId: 'A' }, { groupId: 'B' }, 'next'))).toEqual(['B b1', 'A a1 a2 a3', 'C']);
  });

  it('하위 메뉴는 자기 메뉴 안에서만 순서를 바꾼다', () => {
    expect(names(moveMenuNode(groups, { groupId: 'A', templateId: 'a3' }, { groupId: 'A', templateId: 'a1' }, 'prev'))).toEqual(['A a3 a1 a2', 'B b1', 'C']);
    expect(names(moveMenuNode(groups, { groupId: 'A', templateId: 'a1' }, { groupId: 'A', templateId: 'a2' }, 'next'))).toEqual(['A a2 a1 a3', 'B b1', 'C']);
  });

  it('다른 메뉴로 옮기기, 메뉴 안에 넣기, 단계가 다른 곳, 제자리는 받지 않는다', () => {
    expect(moveMenuNode(groups, { groupId: 'A', templateId: 'a1' }, { groupId: 'B', templateId: 'b1' }, 'next')).toBeNull();
    expect(moveMenuNode(groups, { groupId: 'A', templateId: 'a1' }, { groupId: 'B' }, 'child')).toBeNull();
    expect(moveMenuNode(groups, { groupId: 'A', templateId: 'a1' }, { groupId: 'B' }, 'next')).toBeNull();
    expect(moveMenuNode(groups, { groupId: 'A' }, { groupId: 'B' }, 'child')).toBeNull();
    expect(moveMenuNode(groups, { groupId: 'A' }, { groupId: 'B', templateId: 'b1' }, 'prev')).toBeNull();
    expect(moveMenuNode(groups, { groupId: 'A' }, { groupId: 'B' }, 'prev')).toBeNull();
    expect(moveMenuNode(groups, { groupId: 'A' }, { groupId: 'A' }, 'next')).toBeNull();
  });
});
