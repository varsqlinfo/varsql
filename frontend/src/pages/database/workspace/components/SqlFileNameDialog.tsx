import { useRef, useState } from 'react';
import { FormField } from '@/common/components/form/FormField';
import { Button } from '@/common/components/ui/button';
import { Dialog } from '@/common/components/ui/dialog';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { SQL_TITLE_MAX, validateSqlTitle } from '../sqlTabs';

interface SqlFileNameDialogProps {
  /** null 이면 닫힘 */
  mode: 'new' | 'rename' | null;
  initialTitle?: string;
  onClose: () => void;
  onSubmit: (title: string) => Promise<void>;
  /** 저장하고 닫힐 때 초점을 옮긴다(새 파일이면 편집기로). 옮겼으면 true */
  focusAfterSave?: () => boolean;
}

/** SQL 파일 이름 입력(새 파일 / 이름 바꾸기) */
export function SqlFileNameDialog({ mode, initialTitle = '', ...props }: SqlFileNameDialogProps) {
  if (!mode) return null;
  return <NameForm key={`${mode}-${initialTitle}`} mode={mode} initialTitle={initialTitle} {...props} />;
}

function NameForm({ mode, initialTitle, onClose, onSubmit, focusAfterSave }: Omit<SqlFileNameDialogProps, 'mode'> & { mode: 'new' | 'rename'; initialTitle: string }) {
  const savedRef = useRef(false);
  const [title, setTitle] = useState(initialTitle);
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const message = validateSqlTitle(title);
    setError(message);
    if (message) return;
    setSaving(true);
    try {
      await onSubmit(title);
      savedRef.current = true;
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      title={mode === 'new' ? t('새 SQL 파일') : t('SQL 파일 이름 바꾸기')}
      onClose={onClose}
      className="max-w-md"
      finalFocus={() => savedRef.current && !!focusAfterSave?.()}
      footer={(
        <>
          <Button variant="outline" onClick={onClose}>{t('취소')}</Button>
          <Button onClick={submit} disabled={saving}>{saving ? t('저장 중…') : t('저장')}</Button>
        </>
      )}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <FormField id="sql-file-title" label={t('파일 이름')} required error={error}>
          {(props) => <Input {...props} value={title} maxLength={SQL_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />}
        </FormField>
      </form>
    </Dialog>
  );
}
