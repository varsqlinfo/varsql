import { t } from '@/common/i18n';
/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
/**
 * 사용자 템플릿(객체 메뉴 코드 생성, 텍스트 변환). 문법은 JEXL 템플릿이고 서버(/utils/template-render)가 실행한다.
 * 예전 Handlebars 템플릿({{#each}}, {{name}})은 실행하지 않고 기본값으로 다시 만들도록 안내한다.
 */

export type TemplateResult = { ok: true; value: string } | { ok: false; error: string };

/** 예전 Handlebars 템플릿 안내 */
export const LEGACY_TEMPLATE_MESSAGE = t('예전 Handlebars 형식({{ }}) 템플릿입니다. 템플릿 문법이 JEXL(${ }, $$)로 바뀌었습니다. "기본값으로" 를 눌러 다시 만들거나 도움말을 보고 고치세요.');

/** 예전 Handlebars 템플릿인지. {{ }} 가 있고 JEXL 문법(${ }, 0열 $$)이 없으면 예전 형식으로 본다 */
export function isLegacyTemplate(template: string): boolean {
  if (!/\{\{[^{}]+\}\}/.test(template)) return false;
  return !/\$\{|^\$\$/m.test(template);
}
