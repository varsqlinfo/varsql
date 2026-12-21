import { t } from '@/common/i18n';
/**
 * 화면이 먼저 쓰는 messageCode 문구(원문 한국어, t() 로 지금 언어). 백엔드도 같은 코드의 문구를
 * 요청 언어(nl/messages*.xml)로 header.resultMessage 에 넣어 주므로, 여기 없는 코드는 그 문구를 쓴다.
 */
const messages: Record<string, string> = {
  'msg.login.fail': t('아이디 또는 비밀번호가 올바르지 않습니다.'),
  'msg.data.notfound': t('데이터가 없습니다.'),
  'msg.file.notfound': t('파일이 없습니다.'),
  'answer.msg.notdelete': t('답변이 등록된 글은 삭제할 수 없습니다.'),
  'msg.valid.password.identical': t('비밀번호가 같아야 합니다.'),
  'app.setup.required': t('설치가 필요합니다.'),
};

/** messageCode 에 해당하는 문구. 없으면 undefined */
export function getMessage(code?: string | null): string | undefined {
  return code ? messages[code] : undefined;
}
