export interface AudioFrame {
  time: number
  amplitude: number
  pitch: number | null
}
export interface Genome {
  duration: number
  levels: number[]
  tones: (number | null)[]
}
export const samples = 128
export const clamp = (x: number, lo = 0, hi = 1) =>
  Math.max(lo, Math.min(hi, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
function toneMix(a: number | null, b: number | null, t: number) {
  if (t <= 0) return a
  if (t >= 1) return b
  if (a === null || b === null) return t < 0.5 ? a : b
  return mix(a, b, t)
}
export function analyze(raw: AudioFrame[], duration: number): Genome {
  if (!Number.isFinite(duration) || duration < 0.35)
    throw Error('Запиши не меньше 0,35 секунды.')
  const frames = raw
    .filter((f) => Number.isFinite(f.time) && Number.isFinite(f.amplitude))
    .sort((a, b) => a.time - b.time)
  if (!frames.length)
    throw Error('Не удалось получить данные микрофона. Попробуй ещё раз.')
  const peak = Math.max(...frames.map((f) => clamp(f.amplitude)))
  if (peak < 0.002)
    throw Error('Обнаружена только тишина. Поднеси микрофон ближе и попробуй ещё раз.')
  const values = frames.map((f, i) => {
    const prev = frames[Math.max(0, i - 1)].amplitude
    const next = frames[Math.min(frames.length - 1, i + 1)].amplitude
    const v = clamp(0.76 * f.amplitude + 0.12 * (prev + next))
    return Math.sqrt(v) * (0.65 + 0.35 / Math.sqrt(peak))
  })
  const pitch = frames.map((f) =>
    f.pitch > 0 && Number.isFinite(f.pitch) && f.amplitude >= 0.002
      ? clamp(Math.log2(f.pitch / 50) / 5)
      : null,
  )
  const levels: number[] = [],
    tones: (number | null)[] = []
  let index = 0
  for (let i = 0; i < samples; i++) {
    const time = (duration * i) / (samples - 1)
    while (index + 1 < frames.length && frames[index + 1].time <= time) index++
    const j = Math.min(index + 1, frames.length - 1)
    const t = clamp(
      (time - frames[index].time) /
        Math.max(1e-6, frames[j].time - frames[index].time),
    )
    levels.push(mix(values[index], values[j], t))
    tones.push(toneMix(pitch[index], pitch[j], t))
  }
  return { duration, levels, tones }
}
export function fuse(a: Genome, b: Genome, ratio: number): Genome {
  const t = clamp(ratio)
  if (t === 0) return a
  if (t === 1) return b
  return {
    duration: mix(a.duration, b.duration, t),
    levels: a.levels.map((v, i) => mix(v, b.levels[i], t)),
    tones: a.tones.map((v, i) =>
      v === null ? b.tones[i] : b.tones[i] === null ? v : mix(v, b.tones[i], t),
    ),
  }
}
export const demoNames = ['Бархатная волна', 'Стеклянный импульс', 'Солнечная вспышка']
export function demo(index: number): Genome {
  const duration = [4, 2.5, 5][index]
  const frames: AudioFrame[] = []
  for (let i = 0; i <= duration * 20; i++) {
    const time = i / 20,
      u = time / duration
    const swell = Math.pow(Math.sin(Math.PI * u), 0.8)
    const amplitude = [
      0.05 + swell * (0.4 + 0.3 * Math.cos(13 * u)),
      0.01 + 0.85 * Math.exp(-8 * ((u * 5) % 1)),
      0.08 + swell * (0.25 + 0.45 * u + 0.12 * Math.sin(40 * u)),
    ][index]
    frames.push({
      time,
      amplitude,
      pitch: index === 1 ? null : 140 + 260 * u + 80 * Math.sin(9 * u + index),
    })
  }
  return analyze(frames, duration)
}
