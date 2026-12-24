import type { ShortcutCommand, ShortcutSettings } from './shortcutSettings';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LoadingView } from '@/common/components/StatusView';
import { Button } from '@/common/components/ui/button';
import { Input } from '@/common/components/ui/input';
import { t } from '@/common/i18n';
import { FormAlert } from '@/layouts/AuthLayout';
import {
  DEFAULT_SHORTCUT_SETTINGS,
  eventToShortcut,
  loadShortcutSettings,
  saveShortcutSettings,
  SHORTCUT_COMMANDS,
  shortcutCommandLabel,
  shortcutProblem,
  validateShortcuts,
} from './shortcutSettings';

function isSame(a: ShortcutSettings, b: ShortcutSettings): boolean {
  return SHORTCUT_COMMANDS.every((command) => a[command] === b[command]);
}

/** 설정 > 단축키 설정: SQL 편집기 명령의 단축키. 값은 VTPREFERENCES(main.sqleditor.shortcut)에 저장한다 */
export function ShortcutSettingsSection({ conuid, onDirtyChange }: { conuid: string; onDirtyChange: (dirty: boolean) => void }) {
  const [saved, setSaved] = useState<ShortcutSettings | null>(null);
  const [values, setValues] = useState<ShortcutSettings>({ ...DEFAULT_SHORTCUT_SETTINGS });
  const [error, setError] = useState<{ command?: ShortcutCommand; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void loadShortcutSettings(conuid).then((value) => {
      if (!active) return;
      setSaved(value);
      setValues(value);
    });
    return () => {
      active = false;
    };
  }, [conuid]);

  const dirty = saved !== null && !isSame(values, saved);

  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const change = (command: ShortcutCommand, shortcut: string) => {
    setValues((current) => ({ ...current, [command]: shortcut }));
    const message = shortcutProblem(shortcut);
    setError(message ? { command, message } : null);
  };

  const save = async (value: ShortcutSettings, message: string) => {
    setBusy(true);
    try {
      const next = await saveShortcutSettings(conuid, value);
      setSaved(next);
      setValues(next);
      setError(null);
      toast.success(message);
    } catch (e) {
      setError({ message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const apply = () => {
    const invalid = validateShortcuts(values);
    if (invalid) {
      setError(invalid);
      return;
    }
    void save(values, t('단축키 설정을 저장했습니다. 열려 있는 편집기에 바로 적용됩니다.'));
  };

  if (saved === null) return <LoadingView compact className="py-6" />;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {error && <FormAlert type="error">{error.message}</FormAlert>}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto pr-1">
        <p className="text-xs text-muted-foreground">
          {t('입력 칸을 누른 뒤 쓸 키를 함께 누르세요(예: Ctrl+Shift+E). Ctrl 또는 Alt 와 영문자 / 숫자 / Enter, 또는 F1~F12 를 쓸 수 있습니다. Mac 은 ⌘ 를 Ctrl 로 봅니다.')}
        </p>
        <table className="w-full max-w-2xl text-sm" aria-label={t('단축키 설정')}>
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="w-56 py-1.5 font-medium">{t('명령')}</th>
              <th className="py-1.5 font-medium">{t('단축키')}</th>
              <th className="w-40 py-1.5 font-medium">{t('기본값')}</th>
            </tr>
          </thead>
          <tbody>
            {SHORTCUT_COMMANDS.map((command) => {
              const label = shortcutCommandLabel(command);
              return (
                <tr key={command} className="border-b last:border-b-0">
                  <td className="py-1.5">{label}</td>
                  <td className="py-1.5">
                    <div className="flex items-center gap-1">
                      <Input
                        readOnly
                        value={values[command]}
                        placeholder={t('없음')}
                        aria-label={t('{0} 단축키', label)}
                        aria-invalid={error?.command === command || undefined}
                        className="h-8 w-56 font-mono"
                        onKeyDown={(event) => {
                          // Tab 은 다음 칸으로 넘어가게 둔다
                          if (event.key === 'Tab') return;
                          event.preventDefault();
                          event.stopPropagation();
                          if (event.key === 'Backspace' || event.key === 'Delete') {
                            change(command, '');
                            return;
                          }
                          const shortcut = eventToShortcut(event.nativeEvent);
                          if (shortcut) change(command, shortcut);
                        }}
                      />
                      <Button size="sm" variant="ghost" disabled={!values[command]} aria-label={t('{0} 단축키 지우기', label)} title={t('단축키 지우기')} onClick={() => change(command, '')}>
                        <X />
                      </Button>
                    </div>
                  </td>
                  <td className="py-1.5 font-mono text-xs text-muted-foreground">{DEFAULT_SHORTCUT_SETTINGS[command] || t('없음')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="text-xs text-muted-foreground">
          {t('복사 / 붙여넣기 / 실행 취소 / 찾기 같은 편집기 기본 단축키와 브라우저가 쓰는 단축키(Ctrl+N, Ctrl+T, Ctrl+W, F5 등)는 설정할 수 없습니다.')}
        </p>
      </div>
      <div className="flex justify-end gap-2 border-t pt-2">
        <Button variant="outline" disabled={busy} onClick={() => void save({ ...DEFAULT_SHORTCUT_SETTINGS }, t('단축키 설정을 기본값으로 되돌렸습니다.'))}>{t('기본값으로')}</Button>
        <Button disabled={busy || !dirty} onClick={apply}>{t('적용')}</Button>
      </div>
    </div>
  );
}
