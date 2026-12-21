import type { Note } from '@/pages/user/preferences/apis';
import { create } from 'zustand';
import { fetchNewNotes } from './apis';

/* 읽지 않은 쪽지(상단 쪽지 알림). 실시간 알림을 받거나 쪽지를 읽으면 다시 불러온다 */

interface NoteAlarmState {
  notes: Note[];
  loaded: boolean;
  /** 새 쪽지 알림을 받았는데 아직 목록을 열어 보지 않음 */
  arrived: boolean;
  refresh: () => Promise<void>;
  /** 알림을 받았을 때 */
  notifyArrived: () => void;
  acknowledge: () => void;
  /** 읽음 표시한 쪽지를 목록에서 뺀다 */
  removeNote: (noteId: string) => void;
  reset: () => void;
}

export const useNoteAlarm = create<NoteAlarmState>((set) => ({
  notes: [],
  loaded: false,
  arrived: false,
  refresh: async () => {
    const notes = await fetchNewNotes();
    set({ notes, loaded: true });
  },
  notifyArrived: () => set({ arrived: true }),
  acknowledge: () => set({ arrived: false }),
  removeNote: (noteId) => set((state) => ({ notes: state.notes.filter((item) => item.noteId !== noteId) })),
  reset: () => set({ notes: [], loaded: false, arrived: false }),
}));
