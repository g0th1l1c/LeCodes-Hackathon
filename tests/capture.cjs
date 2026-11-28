const assert = require('node:assert/strict')
const path = require('node:path')
const { Capture } = require(path.resolve(process.argv[2], 'audio.js'))
class Recorder {
  static supported = true
  constructor() {
    this.events = new Map()
    Recorder.last = this
  }
  addEventListener(k, cb) {
    this.events.set(k, cb)
  }
  removeEventListener(k) {
    this.events.delete(k)
  }
  async start(options) {
    assert.equal(options.rate, 20)
    assert.equal(options.maxDuration, 10000)
    assert.equal(options.file, true)
    if (Recorder.deny) throw Error('denied')
    if (Recorder.wait) await Recorder.wait
  }
  async stop() {
    this.stops = (this.stops || 0) + 1
    return { duration: Recorder.duration, file: { name: 'sample.m4a' } }
  }
  cancel() {
    this.cancelled = true
  }
}
global.AudioRecorder = Recorder
async function run() {
  let result = null,
    message = ''
  const c = new Capture(
    () => {},
    (g, f) => {
      result = { g, f }
    },
    (s) => {
      message = s
    },
  )
  Recorder.deny = true
  await c.start()
  assert.match(message, /Enable microphone/)
  assert.equal(c.state, 'idle')
  Recorder.deny = false
  let resolve
  Recorder.wait = new Promise((r) => {
    resolve = r
  })
  const opening = c.start()
  c.cancel()
  resolve()
  await opening
  assert.equal(c.state, 'idle')
  assert.ok(Recorder.last.cancelled)
  Recorder.wait = null
  for (const [duration, level, expected] of [
    [0.1, 0.5, 'short'],
    [2, 0, 'silent'],
    [10, 0.04, 'ok'],
    [1, 1, 'ok'],
  ]) {
    result = null
    message = ''
    Recorder.duration = duration
    await c.start()
    const r = Recorder.last
    r.events.get('level')(level)
    r.events.get('pitch')({ frequency: 220, clarity: 0.9 })
    if (duration === 10) {
      r.events.get('ended')('maxDuration')
      await c.finish()
      await Promise.resolve()
    } else await c.finish()
    assert.equal(r.stops, 1)
    assert.equal(c.state, 'idle')
    assert.equal(r.events.size, 0)
    if (expected === 'ok') {
      assert.ok(result.g.tones.some((v) => v !== null))
      assert.equal(result.f.name, 'sample.m4a')
    } else assert.match(message, expected === 'short' ? /0.35/ : /silence/)
  }
  await c.start()
  c.cancel()
  assert.equal(Recorder.last.events.size, 0)
  assert.equal(c.state, 'idle')
  console.log(
    'Passed mocked capture permission, cancellation, silence, whisper, clipping, repeat and duration limit.',
  )
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
