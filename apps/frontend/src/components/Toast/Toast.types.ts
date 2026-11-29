export interface ToastAction {
  label: string
  onClick: () => void
}

export type ToastVariant = 'success' | 'error'
export type ToastIcon = 'email'

export interface ToastOptions {
  action?: ToastAction
  icon?: ToastIcon
  variant?: ToastVariant
}

export interface ToastItem {
  id: number
  message: string
  action?: ToastAction
  icon?: ToastIcon
  variant: ToastVariant
}
