import { desktopCapturer, ipcMain } from 'electron'
import { IPC } from '../shared/api'
import type { CaptureResult } from '../shared/api'

export function registerCaptureIpc(): void {
  ipcMain.handle(IPC.captureScreenshot, async (): Promise<CaptureResult> => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 1600, height: 1000 },
        fetchWindowIcons: false
      })
      const primary = sources[0]
      if (!primary || primary.thumbnail.isEmpty()) {
        return {
          ok: false,
          error:
            'Tidak ada sumber layar yang tersedia. Di Linux/Wayland, tangkapan layar mungkin memerlukan izin portal.'
        }
      }
      return { ok: true, dataUrl: primary.thumbnail.toDataURL(), name: primary.name }
    } catch (err) {
      return {
        ok: false,
        error: `Tangkapan layar gagal: ${err instanceof Error ? err.message : String(err)}`
      }
    }
  })
}
