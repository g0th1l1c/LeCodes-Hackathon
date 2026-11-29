import { Genome, samples } from './genome'
import { initial, Settings } from './surface'
export interface Work {
  id: string
  name: string
  date: number
  g: Genome
  p: Settings
  kind: 'voice' | 'demo' | 'fusion'
  parents?: string[]
  parentNames?: string[]
  ratio?: number
}
const key = 'echoes.collection.v1'
const previousKey = 'echoform.collection.v1'
let serial = 0
export function create(name: string, g: Genome, kind: Work['kind']): Work {
  const date = Date.now()
  return {
    id:
      date.toString(36) +
      '-' +
      ++serial +
      '-' +
      Math.random().toString(36).slice(2, 7),
    name,
    date,
    g,
    p: initial(),
    kind,
  }
}
function valid(w: Work) {
  const unit = (x: unknown) =>
    typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1
  return (
    w &&
    typeof w.id === 'string' &&
    typeof w.name === 'string' &&
    Number.isFinite(w.date) &&
    ['voice', 'demo', 'fusion'].includes(w.kind) &&
    w.g?.duration > 0 &&
    w.g.duration <= 11 &&
    Array.isArray(w.g.levels) &&
    w.g.levels.length === samples &&
    w.g.levels.every(unit) &&
    Array.isArray(w.g.tones) &&
    w.g.tones.length === samples &&
    w.g.tones.every((v) => v === null || unit(v)) &&
    w.p &&
    [w.p.twist, w.p.complexity, w.p.energy].every(unit) &&
    Number.isInteger(w.p.seed) &&
    [0, 1, 2].includes(w.p.palette) &&
    (w.kind !== 'fusion' ||
      (Array.isArray(w.parents) && w.parents.length === 2 && unit(w.ratio)))
  )
}
export class Archive {
  items: Work[] = []
  issue = ''
  constructor() {
    try {
      const raw = localStorage.getItem(key) ?? localStorage.getItem(previousKey)
      if (raw) {
        const rows = JSON.parse(raw)
        if (!Array.isArray(rows) || !rows.every(valid))
          throw Error('Invalid collection')
        this.items = rows
      }
    } catch (e) {
      this.issue = 'Не удалось прочитать архив. ' + String(e)
    }
  }
  private commit(items: Work[]) {
    if (this.issue) throw Error(this.issue)
    localStorage.setItem(key, JSON.stringify(items))
    this.items = items
  }
  save(w: Work) {
    const copy = JSON.parse(JSON.stringify(w))
    this.commit([copy, ...this.items.filter((x) => x.id !== w.id)])
  }
  remove(id: string) {
    this.commit(this.items.filter((w) => w.id !== id))
  }
}
