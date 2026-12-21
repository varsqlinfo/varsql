import { setGridMessage } from '@daracl/grid-react';
import { t } from '.';

/**
 * @daracl/grid 기본 문구(영어 / 한국어가 섞여 있다)를 화면 언어로 맞춘다. 언어 사전을 읽은 뒤(App 을 불러올 때) 한 번 부른다.
 * {minLength} 같은 이름 자리는 그리드가 채운다.
 */
export function applyComponentMessages(): void {
  setGridMessage({
    required: t('필수 입력 항목입니다.'),
    selection: t('선택'),
    string: {
      minLength: t('{minLength}자 이상 입력하세요.'),
      maxLength: t('{maxLength}자 이하로 입력하세요.'),
      between: t('{minLength} ~ {maxLength}자 사이로 입력하세요.'),
    },
    number: {
      nan: t('숫자만 입력할 수 있습니다.'),
      minimum: t('{minimum} 이상이어야 합니다.'),
      exclusiveMinimum: t('{minimum}보다 커야 합니다.'),
      maximum: t('{maximum} 이하여야 합니다.'),
      exclusiveMaximum: t('{maximum}보다 작아야 합니다.'),
      between: t('{minimum} ~ {maximum} 사이의 값을 입력하세요.'),
      betweenExclusiveMin: t('{minimum}보다 크고 {maximum} 이하여야 합니다.'),
      betweenExclusiveMax: t('{minimum} 이상이고 {maximum}보다 작아야 합니다.'),
      betweenExclusiveMinMax: t('{minimum}보다 크고 {maximum}보다 작아야 합니다.'),
    },
    regexp: {
      mobile: t('휴대폰 번호가 올바르지 않습니다.'),
      email: t('이메일이 올바르지 않습니다.'),
      url: t('URL 이 올바르지 않습니다.'),
      alpha: t('영문만 입력할 수 있습니다.'),
      'alpha-num': t('영문과 숫자만 입력할 수 있습니다.'),
      number: t('숫자만 입력할 수 있습니다.'),
      variable: t('값이 올바르지 않습니다.'),
      'number-char': t('숫자와 문자를 하나 이상씩 넣어야 합니다.'),
      'upper-char': t('대문자를 하나 이상 넣어야 합니다.'),
      'upper-char-special': t('대문자, 소문자, 특수문자를 하나 이상씩 넣어야 합니다.'),
      'upper-char-special-number': t('대문자, 소문자, 특수문자, 숫자를 하나 이상씩 넣어야 합니다.'),
    },
    'search.label': t('찾기'),
    'no.data': t('데이터가 없습니다.'),
    'select.all': t('전체 선택'),
    all: t('전체'),
    select: t('선택'),
    search: t('검색'),
    prev: t('이전'),
    next: t('다음'),
    row: t('행'),
    column: t('열'),
    'export.format': t('내보내기 형식'),
    'context.copy': t('복사'),
    'context.exportFile': t('파일로 내보내기'),
    'export.download': t('다운로드'),
    'export.creating': t('파일 만드는 중'),
    'export.completed': t('다운로드 완료'),
    'export.failed': t('다운로드 실패'),
    'export.unsupportedFormat': t('지원하지 않는 형식입니다.'),
  });
}
