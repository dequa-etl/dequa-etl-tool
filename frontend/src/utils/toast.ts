type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastPayload {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration: number;
}

let counter = 0;

function dispatch(type: ToastType, title: string, message?: string, duration = 4000) {
  const id = `toast-${++counter}`;
  window.dispatchEvent(
    new CustomEvent<ToastPayload>('aegis:toast', { detail: { id, type, title, message, duration } })
  );
}

export const toast = {
  success: (title: string, message?: string) => dispatch('success', title, message),
  error:   (title: string, message?: string) => dispatch('error',   title, message),
  info:    (title: string, message?: string) => dispatch('info',    title, message),
  warning: (title: string, message?: string) => dispatch('warning', title, message),
};
