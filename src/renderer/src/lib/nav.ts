export type Page = 'live' | 'profile' | 'history' | 'settings'

export interface ToastMessage {
  id: number
  text: string
  tone: 'info' | 'success' | 'error'
}

export type ShowToast = (text: string, tone?: ToastMessage['tone']) => void
