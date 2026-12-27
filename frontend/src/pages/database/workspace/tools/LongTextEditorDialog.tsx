import { useState } from 'react';
import { LazyCodeViewer } from '@/common/components/SqlEditor/LazyCodeViewer';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { FormAlert } from '@/layouts/AuthLayout';
import { formatJson, looksLikeHtml } from './ValuePreviewDialog';

interface LongTextEditorDialogProps {
  /** 컬럼 이름 */
  name: string;
  /** 컬럼 타입 이름(안내용) */
  typeName?: string;
  value: string;
  /** 값을 꼭 적어야 하는 컬럼(비우고 적용할 수 없다) */
  required?: boolean;
  /** 적용 : 고친 값을 돌려준다(표 / 폼에 넣는 것은 부른 쪽이 한다) */
  onApply: (value: string) => void;
  onClose: () => void;
}

/**
 * 긴 글(CLOB, TEXT 등) 편집기 팝업. 줄 번호 / 찾기 / 되돌리기가 되는 코드 편집기(Monaco)로 고친다.
 * 내용이 JSON 이면 들여쓰기 정렬을 할 수 있다. 적용을 눌러야 값이 넘어가고, 서버 반영은 데이터 수정 화면의 저장에서 한다.
 */
export function LongTextEditorDialog({ name, typeName, value, required, onApply, onClose }: LongTextEditorDialogProps) {
  const [text, setText] = useState(value);
  const [error, setError] = useState<string | null>(null);
  // 편집기 언어는 처음 값으로 정한다(입력하는 동안 바뀌면 자동 괄호 닫기 등이 달라진다)
  const [language] = useState(() => (looksLikeHtml(value) ? 'xml' : undefined));
  const bodyHeight = Math.max(280, Math.round((typeof window === 'undefined' ? 800 : window.innerHeight) * 0.6));
  const pretty = formatJson(text);

  const apply = () => {
    if (required && text === '') {
      setError(t('값을 입력하세요.'));
      return;
    }
    // 편집기는 OS 에 따라 줄바꿈을 CRLF 로 바꿔 돌려준다. 원래 값의 줄바꿈 표기(CRLF / LF)로 맞춘다
    const lf = text.replace(/\r\n?/g, '\n');
    onApply(value.includes('\r\n') ? lf.replace(/\n/g, '\r\n') : lf);
  };

  return (
    <Dialog
      open
      title={t('{0} 편집', name)}
      onClose={onClose}
      className="max-w-4xl"
      headerActions={pretty !== null && pretty !== text && (
        <Button size="sm" variant="ghost" onClick={() => setText(pretty)}>{t('JSON 정렬')}</Button>
      )}
      footer={(
        <>
          <Button onClick={apply}>{t('적용')}</Button>
          <Button variant="outline" onClick={onClose}>{t('취소')}</Button>
        </>
      )}
    >
      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted-foreground">
          {typeName ? `${typeName} · ` : ''}
          {t('값을 고쳐 적용하면 표에 들어갑니다. 저장을 눌러야 서버에 반영됩니다.')}
          <span className="ml-2 tabular-nums">{t('{0}자', text.length)}</span>
        </p>
        {error && <FormAlert type="error">{error}</FormAlert>}
        <div style={{ height: bodyHeight }} data-testid="long-text-editor">
          <LazyCodeViewer
            className="h-full rounded-md border"
            value={text}
            language={language}
            label={t('{0} 편집', name)}
            onChange={(next) => {
              setText(next);
              setError(null);
            }}
            wordWrap
          />
        </div>
      </div>
    </Dialog>
  );
}
