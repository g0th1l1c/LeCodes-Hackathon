import { analyze, AudioFrame, Genome } from './genome'
export type CaptureState = 'idle' | 'starting' | 'recording' | 'finishing'
export class Capture {
  state: CaptureState = 'idle'
  started = 0
  level = 0
  private invalidate = 0
  private recorder: AudioRecorder | null = null
  private detach = () => {}
  private frames: AudioFrame[] = []
  constructor(
    private changed: () => void,
    private done: (g: Genome, file: File | null) => void,
    private error: (text: string) => void,
  ) {}
  async start() {
    if (this.state !== 'idle') return
    if (!AudioRecorder.supported) {
      this.error(
        'Микрофон недоступен. Открой демо-режим или приложение на телефоне.',
      )
      return
    }
    const id = ++this.invalidate
    const recorder = new AudioRecorder()
    this.recorder = recorder
    this.state = 'starting'
    this.frames = []
    this.level = 0
    this.changed()
    let pitch: number | null = null,
      pitchTime = 0
    const onLevel = (value: number) => {
      if (this.state !== 'recording') return
      this.level = value
      this.frames.push({
        time: (Date.now() - this.started) / 1000,
        amplitude: value,
        pitch: Date.now() - pitchTime < 80 ? pitch : null,
      })
    }
    const onPitch = (p: AudioPitch) => {
      pitch = p.clarity >= 0.6 && p.frequency > 0 ? p.frequency : null
      pitchTime = Date.now()
      const last = this.frames[this.frames.length - 1]
      if (
        last &&
        Math.abs(last.time - (pitchTime - this.started) / 1000) < 0.022
      )
        last.pitch = pitch
    }
    const onEnd = (reason: string) => {
      if (reason === 'failed') {
        this.cancel()
        this.error(
          'Микрофон остановился. Попробуй записать звук ещё раз.',
        )
        return
      }
      void this.finish()
    }
    recorder.addEventListener('level', onLevel)
    recorder.addEventListener('pitch', onPitch)
    recorder.addEventListener('ended', onEnd)
    this.detach = () => {
      recorder.removeEventListener('level', onLevel)
      recorder.removeEventListener('pitch', onPitch)
      recorder.removeEventListener('ended', onEnd)
    }
    try {
      await recorder.start({ rate: 20, maxDuration: 10000, file: true })
      if (id !== this.invalidate) {
        recorder.cancel()
        return
      }
      this.started = Date.now()
      this.state = 'recording'
      this.changed()
    } catch (e) {
      if (id !== this.invalidate) return
      this.cancel()
      this.error(
        String(e).toLowerCase().includes('denied')
          ? 'Разреши доступ к микрофону в настройках устройства и попробуй снова.'
          : 'Не удалось включить микрофон. ' + String(e),
      )
    }
  }
  async finish() {
    if (this.state !== 'recording') return
    const id = this.invalidate
    this.state = 'finishing'
    this.changed()
    try {
      const result = await this.recorder.stop()
      if (id !== this.invalidate) return
      const g = analyze(this.frames, result.duration)
      this.cancel()
      this.done(g, result.file)
    } catch (e) {
      if (id === this.invalidate) {
        this.cancel()
        this.error(String(e))
      }
    }
  }
  cancel() {
    this.invalidate++
    this.detach()
    this.detach = () => {}
    this.recorder?.cancel()
    this.recorder = null
    this.state = 'idle'
    this.frames = []
    this.level = 0
    this.changed()
  }
}
