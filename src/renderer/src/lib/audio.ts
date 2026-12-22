const TARGET_RATE = 16000
const CHUNK_SAMPLES = 2048

const WORKLET_SOURCE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(${CHUNK_SAMPLES});
    this._len = 0;
  }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) {
      for (let i = 0; i < channel.length; i++) {
        this._buf[this._len++] = channel[i];
        if (this._len >= this._buf.length) {
          this.port.postMessage(this._buf.slice(0));
          this._len = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('pcm-capture', PcmCaptureProcessor);
`

let workletUrl: string | null = null

function getWorkletUrl(): string {
  if (!workletUrl) {
    workletUrl = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }))
  }
  return workletUrl
}

function downsample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return input
  const ratio = from / to
  const outLen = Math.max(1, Math.floor(input.length / ratio))
  const out = new Float32Array(outLen)
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio
    const i0 = Math.floor(pos)
    const frac = pos - i0
    const a = input[i0] ?? 0
    const b = input[i0 + 1] ?? a
    out[i] = a + (b - a) * frac
  }
  return out
}

function floatToInt16(input: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(input.length * 2)
  const view = new Int16Array(buffer)
  for (let i = 0; i < input.length; i++) {
    const sample = Math.max(-1, Math.min(1, input[i]))
    view[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
  }
  return buffer
}

export interface CaptureOptions {
  onChunk: (pcm: ArrayBuffer) => void
  onLevel?: (level: number) => void
}

export interface CaptureHandle {
  stop: () => void
}

/**
 * Captures a MediaStream as 16 kHz mono linear16 PCM chunks using an
 * AudioWorklet. Stops every track on the original stream when stopped.
 */
export async function startStreamCapture(
  stream: MediaStream,
  options: CaptureOptions
): Promise<CaptureHandle> {
  const audioTracks = stream.getAudioTracks()
  if (audioTracks.length === 0) {
    stream.getTracks().forEach((track) => track.stop())
    throw new Error('The captured stream does not contain any audio.')
  }

  let ctx: AudioContext
  try {
    ctx = new AudioContext({ sampleRate: TARGET_RATE })
  } catch {
    ctx = new AudioContext()
  }
  try {
    await ctx.resume().catch(() => undefined)
    await ctx.audioWorklet.addModule(getWorkletUrl())
  } catch (err) {
    stream.getTracks().forEach((track) => track.stop())
    void ctx.close().catch(() => undefined)
    throw err
  }

  const sourceRate = ctx.sampleRate
  const source = ctx.createMediaStreamSource(new MediaStream(audioTracks))
  const node = new AudioWorkletNode(ctx, 'pcm-capture', {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    channelCount: 1
  })
  const mute = ctx.createGain()
  mute.gain.value = 0
  source.connect(node)
  node.connect(mute)
  mute.connect(ctx.destination)

  let stopped = false
  node.port.onmessage = (event: MessageEvent) => {
    if (stopped) return
    const floats = event.data as Float32Array
    const resampled = sourceRate === TARGET_RATE ? floats : downsample(floats, sourceRate, TARGET_RATE)
    if (options.onLevel) {
      let sum = 0
      for (let i = 0; i < resampled.length; i += 4) sum += resampled[i] * resampled[i]
      const rms = Math.sqrt(sum / Math.ceil(resampled.length / 4))
      options.onLevel(Math.min(1, rms * 6))
    }
    options.onChunk(floatToInt16(resampled))
  }

  const stop = (): void => {
    if (stopped) return
    stopped = true
    try {
      node.port.onmessage = null
      source.disconnect()
      node.disconnect()
      mute.disconnect()
    } catch {
      /* already disconnected */
    }
    stream.getTracks().forEach((track) => {
      try {
        track.stop()
      } catch {
        /* ignore */
      }
    })
    void ctx.close().catch(() => undefined)
  }

  return { stop }
}

export async function openMicStream(deviceId?: string): Promise<MediaStream> {
  const audio: MediaTrackConstraints = {
    channelCount: 1,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true
  }
  if (deviceId) audio.deviceId = { exact: deviceId }
  return navigator.mediaDevices.getUserMedia({ audio, video: false })
}

export async function openDeviceStream(deviceId: string): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { deviceId: { exact: deviceId }, channelCount: 1 },
    video: false
  })
}

export async function openSystemAudioStream(): Promise<MediaStream> {
  if (typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
    throw new Error(
      'System audio capture is not available on this platform. Choose a microphone or virtual audio input instead.'
    )
  }
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
  if (stream.getAudioTracks().length === 0) {
    stream.getTracks().forEach((track) => track.stop())
    throw new Error(
      'No system audio was shared. On Windows allow audio sharing when prompted; on macOS install a virtual audio device such as BlackHole and pick it as the audio source; on Linux choose your "Monitor of …" input device.'
    )
  }
  return stream
}

export async function listAudioInputs(warmUp = false): Promise<MediaDeviceInfo[]> {
  try {
    if (warmUp) {
      // Labels (and PulseAudio/PipeWire monitor sources) are only listed after permission is granted.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((track) => track.stop())
    }
    const devices = await navigator.mediaDevices.enumerateDevices()
    return devices.filter((device) => device.kind === 'audioinput')
  } catch {
    return []
  }
}
