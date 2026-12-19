export interface AppToast {
  id: string
  message: string
}

export const APP_TOAST_EVENT = "charoensap:toast"

export function notifySuccess(message: string) {
  window.dispatchEvent(
    new CustomEvent<AppToast>(APP_TOAST_EVENT, {
      detail: { id: crypto.randomUUID(), message },
    })
  )
}
