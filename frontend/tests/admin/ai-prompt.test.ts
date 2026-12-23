import { describe, expect, it } from 'vitest';
import { aiPromptPayload, copyAiPromptForm, newAiPromptForm } from '@/pages/admin/aiApis';
import { defaultCompareTarget } from '@/pages/admin/pages/AiPromptHistoryDialog';
import { AI_PROMPT_COMMON_SECTIONS, aiPromptScopeText, aiPromptStatus, missingCommonSections, validateAiPrompt } from '@/pages/admin/pages/AiPromptsPage';

const commonText = (skip = '') => AI_PROMPT_COMMON_SECTIONS.filter((name) => name !== skip).map((name) => `# ${name}\n\ntext\n`).join('\n');

describe('validateAiPrompt', () => {
  it('이름과 내용(한 언어 이상)은 필수', () => {
    expect(Object.keys(validateAiPrompt(newAiPromptForm())).sort()).toEqual(['contents', 'promptName']);
    const form = { ...newAiPromptForm('ddl'), promptName: 'DDL', contents: { ko: '', en: '## DDL\n\n- rule', ja: '', zh: '' } };
    expect(validateAiPrompt(form)).toEqual({});
    expect(validateAiPrompt({ ...form, promptName: 'n'.repeat(256) }).promptName).toBeDefined();
    expect(validateAiPrompt({ ...form, description: 'd'.repeat(2001) }).description).toBeDefined();
  });

  it('공통 프롬프트는 입력한 언어마다 구역이 모두 있어야 한다', () => {
    const form = { ...newAiPromptForm('common'), promptName: 'common', contents: { ko: commonText(), en: '', ja: '', zh: '' } };
    expect(validateAiPrompt(form)).toEqual({});
    const broken = validateAiPrompt({ ...form, contents: { ...form.contents, en: commonText('labels') } });
    expect(broken.contents).toContain('# labels');
    expect(broken.contents).toContain('English');
  });
});

describe('missingCommonSections', () => {
  it('"# 이름" 줄만 구역으로 본다(주석과 소제목 제외)', () => {
    expect(missingCommonSections(commonText())).toEqual([]);
    expect(missingCommonSections(commonText('retry-empty'))).toEqual(['retry-empty']);
    expect(missingCommonSections(`${commonText('labels')}\n<!--\n# labels\n-->\n## labels\n`)).toEqual(['labels']);
    expect(missingCommonSections(commonText().replace(/\n/g, '\r\n'))).toEqual([]);
  });
});

describe('aiPromptPayload', () => {
  it('내용은 언어별 JSON 문자열로 보낸다', () => {
    const form = { ...newAiPromptForm('select'), promptName: ' SELECT ', useYn: 'N' as const, contents: { ko: '규칙', en: 'rule', ja: '', zh: '' } };
    const payload = aiPromptPayload(form, true);
    expect(payload).toMatchObject({ promptId: undefined, promptName: 'SELECT', promptType: 'select', useYn: false, publish: true });
    expect(JSON.parse(String(payload.contents))).toEqual({ ko: '규칙', en: 'rule', ja: '', zh: '' });
    expect(aiPromptPayload({ ...form, promptId: 'p1' }, false)).toMatchObject({ promptId: 'p1', publish: false });
  });
});

describe('적용 대상과 복사', () => {
  it('적용 대상(Provider / 모델)을 함께 보낸다', () => {
    const form = { ...newAiPromptForm('ddl'), promptName: 'DDL', providerId: 'p1', modelId: 'm1', contents: { ko: 'a', en: '', ja: '', zh: '' } };
    expect(aiPromptPayload(form, false)).toMatchObject({ providerId: 'p1', modelId: 'm1' });
    expect(aiPromptPayload(newAiPromptForm(), false)).toMatchObject({ providerId: '', modelId: '' });
  });

  it('적용 대상 글은 모델 > Provider > 전체', () => {
    expect(aiPromptScopeText({ providerId: null, modelId: null })).toBe('전체');
    expect(aiPromptScopeText({ providerId: 'p1', providerName: 'OpenAI', modelId: null })).toBe('OpenAI');
    expect(aiPromptScopeText({ providerId: 'p1', providerName: 'OpenAI', modelId: 'm1', modelName: 'GPT' })).toBe('GPT');
    expect(aiPromptScopeText({ providerId: 'p1', modelId: 'm1' })).toBe('m1');
  });

  it('복사는 새 프롬프트(id 없음, 사용 안 함)이고 내용은 원본과 따로 논다', () => {
    const form = { ...newAiPromptForm('ddl'), promptId: 'p9', promptName: 'DDL', providerId: 'p1', modelId: 'm1', contents: { ko: 'a', en: 'b', ja: '', zh: '' } };
    const copied = copyAiPromptForm(form, 'DDL (복사)');
    expect(copied).toMatchObject({ promptId: '', promptName: 'DDL (복사)', promptType: 'ddl', useYn: 'N', providerId: 'p1', modelId: 'm1', contents: form.contents });
    expect(copied.contents).not.toBe(form.contents);
    expect(copyAiPromptForm(form, 'n'.repeat(300)).promptName).toHaveLength(255);
  });
});

describe('게시 상태와 비교 대상', () => {
  it('aiPromptStatus', () => {
    expect(aiPromptStatus({ currentVersion: 1, publishedVersion: 0 })).toBe('게시 안 함');
    expect(aiPromptStatus({ currentVersion: 2, publishedVersion: 2 })).toBe('v2');
    expect(aiPromptStatus({ currentVersion: 3, publishedVersion: 2 })).toBe('v2 (저장 v3)');
  });

  it('비교 대상의 기본값은 바로 앞 버전, 없으면 편집 중인 내용', () => {
    const versions = [{ version: 4 }, { version: 2 }, { version: 1 }];
    expect(defaultCompareTarget(versions, 4)).toBe(2);
    expect(defaultCompareTarget(versions, 2)).toBe(1);
    expect(defaultCompareTarget(versions, 1)).toBe('editing');
  });
});
