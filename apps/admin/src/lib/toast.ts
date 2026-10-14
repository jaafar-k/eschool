export type ToastTone = 'error' | 'success' | 'info';

export type ToastItem = {
  id: string;
  message: string;
  tone: ToastTone;
};

type Listener = (items: ToastItem[]) => void;

const DEFAULT_MS: Record<ToastTone, number> = {
  error: 6000,
  success: 4000,
  info: 4000,
};

let items: ToastItem[] = [];
const listeners = new Set<Listener>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function emit() {
  for (const listener of listeners) listener(items);
}

function dismiss(id: string) {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  items = items.filter((t) => t.id !== id);
  emit();
}

function push(message: string, tone: ToastTone, ms = DEFAULT_MS[tone]) {
  const text = message.trim();
  if (!text) return;
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  items = [...items.slice(-4), { id, message: text, tone }];
  emit();
  timers.set(
    id,
    setTimeout(() => dismiss(id), ms),
  );
}

export const toast = {
  error: (message: string) => push(message, 'error'),
  success: (message: string) => push(message, 'success'),
  info: (message: string) => push(message, 'info'),
  dismiss,
  subscribe(listener: Listener) {
    listeners.add(listener);
    listener(items);
    return () => {
      listeners.delete(listener);
    };
  },
};
