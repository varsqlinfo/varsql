/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isLegacyTemplate, LEGACY_TEMPLATE_MESSAGE } from '@/common/utils/template';
import { renderTemplate } from '@/pages/database/workspace/apis/tools';
import { convertText, parseConvertTemplates, splitText } from '@/pages/database/workspace/tools/ConvertTextDialog';
import { generateFromTemplate, parseUserTemplates } from '@/pages/database/workspace/tools/userTemplates';
// 기본 설정 원본(varsql-core)
import xml from '../../../backend/varsql-core/src/main/resources/preferences/contextmenu/contextMenu.xml?raw';
import convertXml from '../../../backend/varsql-core/src/main/resources/preferences/text/convertText.xml?raw';

// 템플릿은 서버(JEXL)가 실행한다. 화면은 넘기는 값과 결과 처리만 확인한다(실행 결과는 varsql-core UserTemplateFactoryTest)
vi.mock('@/pages/database/workspace/apis/tools', () => ({
  renderTemplate: vi.fn(),
}));
const render = vi.mocked(renderTemplate);

const cdata = (source: string, tag: string) =>
  [...source.matchAll(new RegExp(`<${tag}>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>\\s*</${tag}>`, 'g'))].map((match) => match[1]);

beforeEach(() => {
  render.mockReset();
});

describe('텍스트 변환(JEXL 템플릿, 서버 실행)', () => {
  it('single: 줄마다 나누고 작은따옴표와 \\ 를 escape 한다', () => {
    expect(splitText('a\nb\'c\nd\\e', 'newline', 'single')).toEqual(['a', 'b\\\'c', 'd\\\\e']);
  });

  it('\\r\\n 줄 끝도 줄바꿈으로 나눈다', () => {
    expect(splitText('a\r\nb\rc', 'newline', 'single')).toEqual(['a', 'b', 'c']);
  });

  it('java: 큰따옴표와 \\ escape, 쉼표로 나누기', () => {
    expect(splitText('x"y,z\\w', 'comma', 'java')).toEqual(['x\\"y', 'z\\\\w']);
    expect(splitText('a b', 'space', 'direct')).toEqual(['a', 'b']);
  });

  it('서버에 datas / items 를 넘기고 결과를 돌려준다', async () => {
    render.mockResolvedValue('\'a\'\n,\'b\'');
    const result = await convertText('C1', 'a\nb', 'newline', 'single', '$$ for (var d : datas) {\n${d.text}\n$$ }');
    expect(result).toEqual({ ok: true, value: '\'a\'\n,\'b\'' });
    expect(render).toHaveBeenCalledWith('C1', '$$ for (var d : datas) {\n${d.text}\n$$ }', { datas: [{ text: 'a' }, { text: 'b' }], items: ['a', 'b'] }, true);
  });

  it('템플릿 오류는 서버 메시지로', async () => {
    render.mockRejectedValue(new Error('문법 오류 (1줄 3열) : in \'(\''));
    expect(await convertText('C1', 'a', 'newline', 'single', '${h:camelCase(}')).toEqual({ ok: false, error: '문법 오류 (1줄 3열) : in \'(\'' });
  });

  it('예전 Handlebars 템플릿은 실행하지 않고 기본값으로 다시 만들도록 안내한다', async () => {
    const result = await convertText('C1', 'a', 'newline', 'single', '{{#each datas}}\'{{text}}\'{{/each}}');
    expect(result).toEqual({ ok: false, error: LEGACY_TEMPLATE_MESSAGE });
    expect(render).not.toHaveBeenCalled();
  });

  it('기본 텍스트 변환 템플릿(convertText.xml)은 JEXL 이다', () => {
    const codes = cdata(convertXml, 'code');
    expect(codes).toHaveLength(5);
    codes.forEach((code) => {
      expect(isLegacyTemplate(code), code).toBe(false);
      expect(code).toContain('$$ for');
    });
  });

  it('설정 값 파싱: 배열만, key 없는 항목 제외', () => {
    expect(parseConvertTemplates('[{"key":"single","name":"(\')Single","code":"x"},{"name":"no key"}]')).toEqual([{ key: 'single', name: '(\')Single', code: 'x' }]);
    expect(parseConvertTemplates('{}')).toEqual([]);
    expect(parseConvertTemplates('not json')).toEqual([]);
  });
});

describe('예전 템플릿 판별', () => {
  it('{{ }} 만 있으면 예전 형식, JEXL 문법이 있으면 아니다', () => {
    expect(isLegacyTemplate('{{table.name}}')).toBe(true);
    expect(isLegacyTemplate('{{#each columns}}{{name}}{{/each}}')).toBe(true);
    expect(isLegacyTemplate('${table.name}')).toBe(false);
    expect(isLegacyTemplate('$$ for (var c : columns) {\n{{if a}} ${c.name}\n$$ }')).toBe(false);
    expect(isLegacyTemplate('select 1')).toBe(false);
  });
});

describe('객체 메뉴 사용자 템플릿', () => {
  const columns = [{ name: 'USER_ID', typeName: 'VARCHAR', typeCode: 12, constraints: 'PK', comment: '사용자 아이디' }];
  const table = { name: 'TB_USER', remarks: '사용자' };

  it('서버에 table / columns 를 넘기고 결과는 앞뒤 공백을 지운다(trim)', async () => {
    render.mockResolvedValue('select * from TB_USER');
    const result = await generateFromTemplate('C1', { name: 's', viewMode: 'editor', main: 'select * from ${table.name}' }, table, columns);
    expect(result).toEqual({ ok: true, value: 'select * from TB_USER' });
    expect(render).toHaveBeenCalledWith('C1', 'select * from ${table.name}', { table, columns }, true);
  });

  it('예전 Handlebars 템플릿은 안내 메시지', async () => {
    const result = await generateFromTemplate('C1', { name: 's', viewMode: 'editor', main: 'select * from {{table.name}}' }, table, columns);
    expect(result).toEqual({ ok: false, error: LEGACY_TEMPLATE_MESSAGE });
  });

  it('기본 설정(contextMenu.xml)의 템플릿은 모두 JEXL 이다', () => {
    const mains = cdata(xml, 'main');
    expect(mains).toHaveLength(12);
    mains.forEach((main) => {
      expect(isLegacyTemplate(main), main).toBe(false);
      expect(main.includes('${') || main.includes('$$')).toBe(true);
    });
  });

  it('설정 값 파싱: 배열 또는 { items }', () => {
    const groups = [{ name: 'mybatis', templateInfos: [{ name: 'insert', viewMode: 'editor', main: 'x' }, { name: 'bad' }] }, { name: 'empty', templateInfos: [] }];
    expect(parseUserTemplates(JSON.stringify(groups))).toEqual([{ name: 'mybatis', templates: [{ name: 'insert', viewMode: 'editor', main: 'x' }] }]);
    expect(parseUserTemplates(JSON.stringify({ items: groups }))).toHaveLength(1);
    expect(parseUserTemplates('[1')).toEqual([]);
  });
});
