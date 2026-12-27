import type { RichEditorProps } from './LazyRichEditor';
import { Editor } from '@hugerte/hugerte-react';
// 본체(전역 hugerte) → 모델 / 테마 / 스킨 / 플러그인(hugerteParts) → 이 파일 순서로 읽는다(LazyRichEditor)
import hugerte from 'hugerte';
import { useDarkMode } from '@/common/hooks/useDarkMode';
import { getLang, t } from '@/common/i18n';
import { HUGERTE_KO } from './hugerteKo';
import { uploadBoardImage } from './imageUpload';

hugerte.addI18n('ko_KR', HUGERTE_KO);

/** 서버 Safelist(jsoup)에 남는 태그로 서식을 만든다(style 속성은 지워지므로 u / strike 태그 사용) */
const FORMATS = {
  underline: { inline: 'u', exact: true },
  strikethrough: { inline: 'strike', exact: true },
};

const TOOLBAR = {
  full: 'undo redo | blocks | bold italic underline strikethrough | bullist numlist blockquote | link image table codesample hr | removeformat code',
  compact: 'bold italic strikethrough | bullist numlist blockquote | link codesample',
};

const CODE_LANGUAGES = [
  { text: 'SQL', value: 'sql' },
  { text: 'Java', value: 'java' },
  { text: 'JavaScript', value: 'javascript' },
  { text: 'XML / HTML', value: 'markup' },
  { text: 'JSON', value: 'json' },
  { text: 'Shell', value: 'bash' },
  { text: 'Text', value: 'plaintext' },
];

/** HugeRTE 서식 편집기(게시판 글 / 댓글). LazyRichEditor 로 필요할 때만 읽는다 */
export default function RichEditor({ id, label, value, onChange, height = 360, compact = false, disabled = false, placeholder }: RichEditorProps) {
  const dark = useDarkMode();
  return (
    <Editor
      // 테마를 바꾸면 스킨을 다시 입히려고 새로 만든다
      key={dark ? 'dark' : 'light'}
      id={id}
      value={value}
      disabled={disabled}
      onEditorChange={(html) => onChange(html)}
      init={{
        height,
        // 한국어 팩만 넣었다. 다른 언어는 HugeRTE 기본(영어)
        language: getLang() === 'ko' ? 'ko_KR' : undefined,
        menubar: false,
        statusbar: !compact,
        branding: false,
        promotion: false,
        skin_url: dark ? 'dark' : 'default',
        content_css: dark ? 'dark' : 'default',
        content_style: 'body { font-size: 14px; line-height: 1.6; } pre { white-space: pre-wrap; }',
        plugins: compact ? 'autolink link lists codesample' : 'autolink code codesample image link lists searchreplace table',
        toolbar: compact ? TOOLBAR.compact : TOOLBAR.full,
        toolbar_mode: 'wrap',
        block_formats: t('본문=p; 제목 1=h1; 제목 2=h2; 제목 3=h3; 제목 4=h4; 서식 있는 텍스트=pre'),
        formats: FORMATS,
        codesample_languages: CODE_LANGUAGES,
        // 붙여넣거나 끌어다 놓은 그림은 서버에 올리고 그 주소로 넣는다(data: 주소는 서버에서 지워진다)
        paste_data_images: true,
        automatic_uploads: true,
        images_file_types: 'jpeg,jpg,png,gif,webp',
        images_reuse_filename: false,
        images_upload_handler: async (blobInfo: { blob: () => Blob; filename: () => string }) => {
          try {
            return await uploadBoardImage(blobInfo.blob(), blobInfo.filename());
          } catch (error) {
            // 올리지 못한 그림은 본문에서 뺀다(남겨 두면 저장할 때 서버가 지운다)
            throw Object.assign(new Error(error instanceof Error ? error.message : t('그림을 올리지 못했습니다.')), { remove: true });
          }
        },
        image_uploadtab: false,
        image_dimensions: true,
        link_default_target: '_blank',
        link_assume_external_targets: 'https',
        convert_urls: false,
        table_default_styles: {},
        table_style_by_css: false,
        placeholder,
        iframe_aria_text: label,
      } as never}
    />
  );
}
