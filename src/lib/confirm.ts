import { useSyncExternalStore } from 'react';

// Stocky's own dialogs (rendered by <DialogHost /> at the root) instead of the system alert, so a
// question looks like the rest of the app on iOS, Android and web alike. Same API as before:
// confirmDialog() resolves true/false, notify() just shows a message.

export type DialogTone = 'default' | 'destructive' | 'info';

export type DialogRequest = {
  id: number;
  title: string;
  message?: string;
  confirm: string;
  /** No cancel button for plain messages. */
  cancel?: string;
  tone: DialogTone;
  resolve: (ok: boolean) => void;
};

type ConfirmOptions = {
  title: string;
  message?: string;
  /** Label of the go-ahead button. */
  confirm: string;
  cancel?: string;
  destructive?: boolean;
};

let queue: DialogRequest[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function push(request: Omit<DialogRequest, 'id'>) {
  queue = [...queue, { ...request, id: nextId++ }];
  emit();
}

/** Close the dialog on top, answering it. Called by the host. */
export function settleDialog(id: number, ok: boolean) {
  const found = queue.find((d) => d.id === id);
  if (!found) return;
  queue = queue.filter((d) => d.id !== id);
  emit();
  found.resolve(ok);
}

/** The dialog that should be on screen now (one at a time; later ones wait their turn). */
export function useCurrentDialog(): DialogRequest | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => queue[0] ?? null,
  );
}

/** Resolves true when the person confirms. */
export function confirmDialog({ title, message, confirm, cancel = 'Cancel', destructive }: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => push({ title, message, confirm, cancel, tone: destructive ? 'destructive' : 'default', resolve }));
}

/** A simple message with an OK button. */
export function notify(title: string, message?: string) {
  push({ title, message, confirm: 'OK', tone: 'info', resolve: () => {} });
}
