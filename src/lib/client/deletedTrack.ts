'use client';

import { useSyncExternalStore } from 'react';

/** The track deleted last, while its "Undo" notice is shown (see UndoDelete). Outlives the editor it was deleted in. */
export interface DeletedTrack {
  songId: number;
  arrangementId: number;
  title: string;
  /** When it was deleted (epoch ms): a second deletion starts a new notice. */
  at: number;
}

let deleted: DeletedTrack | null = null;
const listeners = new Set<() => void>();

/** Shows the notice for a track that was just deleted; null takes it away. */
export function setDeletedTrack(next: DeletedTrack | null): void {
  deleted = next;
  listeners.forEach((l) => l());
}

export const useDeletedTrack = (): DeletedTrack | null =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    () => deleted,
    () => null,
  );
