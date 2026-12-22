/// <reference types="vite/client" />
import type { PodiumApi } from '../../shared/api'

declare global {
  interface Window {
    podium: PodiumApi
  }
}

export {}
