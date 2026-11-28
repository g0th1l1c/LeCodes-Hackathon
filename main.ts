import { Capture } from './audio'
import { Archive, create, Work } from './archive'
import { clamp, demo, demoNames, fuse, Genome } from './genome'
import { initial, Mode, mutate } from './surface'
import { inks, Stage } from './stage'
import {
  accent,
  action,
  dark,
  label,
  muted,
  panel,
  paper,
  row,
  slider,
} from './ui'

type Page = 'Capture' | 'Laboratory' | 'Fusion' | 'Archive'
let page: Page = 'Capture',
  demoMenu = false,
  tuning = false
const archive = new Archive()
const files = new Map<string, { file: File; work: Work }>()
const idle = demo(0)
let current: Work = null,
  left: Work = null,
  right: Work = null,
  ratio = 0.5,
  hybrid: Work = null
let editId = '',
  deleteId = '',
  selectSide = '',
  notice = '',
  draftName = ''
let archiveReturn: Page = 'Capture'
let player: AudioPlayer = null,
  playing: Work = null
const stage = new Stage(idle, initial())
let live = label(''),
  meter = UIBox(),
  elapsed = label('')
let archiveScreen: UIScreen = null
let insetTop = 100,
  insetBottom = 220
const capture = new Capture(
  () => {
    if (page === 'Capture') draw()
  },
  (g, file) => {
    current = create(
      'Voice ' + new Date().toISOString().slice(11, 19),
      g,
      'voice',
    )
    if (file) files.set(current.id, { work: current, file })
    lab(current, true)
  },
  (msg) => {
    notice = msg
    draw()
  },
)

function stopSound() {
  if (player) player.stop()
  player = null
  playing = null
}
function play(w: Work) {
  if (playing?.id === w.id) {
    stopSound()
    draw()
    return
  }
  stopSound()
  const file = files.get(w.id)?.file
  if (!file) {
    notice =
      w.kind === 'demo'
        ? 'Synthetic study · no audio track.'
        : 'Original audio is available in the recording session.'
    draw()
    return
  }
  try {
    const active = new AudioPlayer(file)
    player = active
    playing = w
    active.addEventListener('completed', () => {
      if (player === active) {
        stopSound()
        draw()
      }
    })
    active.play()
  } catch (e) {
    stopSound()
    notice = 'Playback failed. ' + String(e)
  }
  draw()
}
function guard(fn: () => void) {
  try {
    fn()
  } catch (e) {
    notice = 'Could not save the change. ' + String(e)
    draw()
  }
}
function cleanFiles() {
  const keep = new Set(archive.items.map((w) => w.id))
  if (current) keep.add(current.id)
  for (const work of [...archive.items, current])
    for (const id of work?.parents || []) keep.add(id)
  for (const id of files.keys()) if (!keep.has(id)) files.delete(id)
}
function switchTo(next: Page) {
  const wasArchive = page === 'Archive'
  page = next
  notice = ''
  demoMenu = false
  selectSide = ''
  editId = ''
  deleteId = ''
  if (capture.state !== 'idle') capture.cancel()
  stopSound()
  if (next === 'Archive')
    archiveReturn = wasArchive
      ? archiveReturn
      : current
        ? 'Laboratory'
        : 'Capture'
  draw()
  if (wasArchive && next !== 'Archive') {
    stage.scene.open()
    archiveScreen?.destroy()
    archiveScreen = null
  }
}
function home() {
  switchTo('Capture')
  stage.object(idle, initial(), true)
}
function lab(w: Work, birth = false) {
  current = JSON.parse(JSON.stringify(w))
  cleanFiles()
  tuning = false
  switchTo('Laboratory')
  stage.object(current.g, current.p, birth)
}
function save(w: Work) {
  guard(() => {
    archive.save(w)
    notice = 'Saved to Archive'
    draw()
  })
}
function makeHybrid() {
  const g = fuse(left.g, right.g, ratio)
  if (!hybrid) hybrid = create('Fusion study', g, 'fusion')
  hybrid.g = g
  hybrid.parents = [left.id, right.id]
  hybrid.ratio = ratio
  hybrid.parentNames = [left.name, right.name]
  stage.object(g, hybrid.p)
}
function fusion() {
  if (!current) return
  const other = archive.items.find((w) => w.id !== current.id)
  if (!other) {
    notice = 'Save a second work to choose two Fusion sources.'
    draw()
    return
  }
  left = current
  right = other
  ratio = 0.5
  hybrid = null
  makeHybrid()
  switchTo('Fusion')
}
function back() {
  if (page === 'Archive') {
    if (archiveReturn === 'Laboratory' && current) lab(current)
    else home()
  } else if (page === 'Fusion') lab(current)
  else if (page === 'Laboratory') home()
  else if (capture.state !== 'idle') capture.cancel()
  else if (demoMenu) {
    demoMenu = false
    draw()
  }
}
function heading() {
  const tag = label('ECHOFORM', 13, accent).style({
    fontWeight: 700,
    letterSpacing: 3,
  })
  const title =
    page === 'Capture'
      ? 'Sound becomes matter.'
      : page === 'Laboratory'
        ? current.name
        : page === 'Fusion'
          ? 'Fusion'
          : 'Archive'
  return UIColumn(
    tag,
    label(title, page === 'Capture' ? 28 : 32).style({
      fontWeight: 600,
      lineClamp: page === 'Capture' ? 2 : 1,
    }),
    label(
      page === 'Capture'
        ? 'Voice sculpture studio'
        : page === 'Archive'
          ? 'Your sound collection'
          : page === 'Fusion'
            ? 'Blend two sound genomes'
            : current.kind.toUpperCase() +
              '   /   ' +
              current.g.duration.toFixed(1) +
              ' s',
      13,
      muted,
    ),
  ).style({ gap: 5, pt: 14 })
}
function footerInfo(msg: string) {
  return label(msg, 13, muted)
}
function capturePanel() {
  const state = capture.state
  elapsed = label('0.0 / 10 s', 14)
  meter = UIBox().style({ width: 2, height: 4, bgColor: '#F43F5E' })
  if (state !== 'idle') {
    return UIColumn(
      row(
        label(
          state === 'starting'
            ? 'Opening microphone'
            : state === 'finishing'
              ? 'Forming sculpture'
              : '●  Recording',
          15,
          '#FF728B',
        ),
        elapsed,
      ),
      UIBox(meter).style({
        height: 4,
        bgColor: '#34313B',
        alignItems: 'flex-start',
      }),
      row(
        action(
          'Finish',
          () => {
            void capture.finish()
          },
          true,
        ),
        action('Cancel', () => capture.cancel()),
      ),
    ).style({ gap: 12 })
  }
  if (demoMenu)
    return UIColumn(
      label('Demo Mode', 20),
      footerInfo('Choose a synthetic sound study.'),
      row(
        ...demoNames.map((name, i) =>
          action(name, () => lab(create(name, demo(i), 'demo'), true)),
        ),
      ),
      action('Back', back),
    ).style({ gap: 8 })
  return UIColumn(
    action(
      '●   Record sound',
      () => {
        notice = ''
        void capture.start()
      },
      true,
    ).style({ height: 52 }),
    row(
      action('Demo Mode', () => {
        demoMenu = true
        notice = ''
        draw()
      }),
      action('Archive', () => switchTo('Archive')),
      current ? action('Last work', () => lab(current)) : null,
    ),
  ).style({ gap: 9 })
}
function modes(w: Work) {
  return row(
    ...(['Organic', 'Crystal', 'Energy'] as Mode[]).map((mode) =>
      action(
        mode,
        () => {
          w.p.mode = mode
          stage.object(w.g, w.p)
          draw()
        },
        mode === w.p.mode,
      ),
    ),
  )
}
function palette(w: Work) {
  const names = ['Iris', 'Lagoon', 'Ember']
  return row(
    ...names.map((n, i) =>
      action(
        n,
        () => {
          w.p.palette = i
          stage.object(w.g, w.p)
          draw()
        },
        i === w.p.palette,
      ).style({ borderBottomWidth: 2, borderColor: inks[i] }),
    ),
  )
}
function sourcePlayback(w: Work) {
  if (files.has(w.id))
    return action(playing?.id === w.id ? 'Stop' : 'Play original', () =>
      play(w),
    )
  if (w.kind === 'fusion') {
    const parents = (w.parents || []).map(
      (id) =>
        archive.items.find((x) => x.id === id) ||
        files.get(id)?.work ||
        (current?.id === id ? current : null),
    )
    return row(
      ...parents.map((src, i) =>
        src && files.has(src.id)
          ? action('Play ' + (i ? 'B' : 'A'), () => play(src))
          : null,
      ),
      parents.some((s) => s && files.has(s.id))
        ? null
        : footerInfo('Genome blend · no audio track'),
    )
  }
  return footerInfo(
    w.kind === 'demo'
      ? 'Synthetic study'
      : 'Original audio expired after restart',
  )
}
function labPanel() {
  if (tuning)
    return UIColumn(
      modes(current),
      ...(['twist', 'complexity', 'energy'] as const).map((key) =>
        slider(key[0].toUpperCase() + key.slice(1), current.p[key], (v) => {
          current.p[key] = v
          stage.object(current.g, current.p)
        }),
      ),
      palette(current),
      row(
        action('Mutate', () => {
          current.p = mutate(current.p)
          stage.object(current.g, current.p)
          draw()
        }),
        action('Reset', () => {
          current.p = initial()
          stage.object(current.g, current.p)
          draw()
        }),
        action(
          'Done',
          () => {
            tuning = false
            draw()
          },
          true,
        ),
      ),
    ).style({ gap: 3 })
  return UIColumn(
    current.kind === 'fusion' && current.parentNames
      ? footerInfo(
          current.parentNames.join('  ×  ') +
            '  ·  ' +
            Math.round(current.ratio * 100) +
            '% B',
        )
      : null,
    modes(current),
    row(
      action('Tune', () => {
        tuning = true
        draw()
      }),
      action('Fusion', fusion),
      action('Save', () => save(current), true),
    ),
    row(
      sourcePlayback(current),
      action('Capture', home),
      action('Archive', () => switchTo('Archive')),
    ),
  ).style({ gap: 8 })
}
function fusionPanel() {
  if (selectSide) {
    const exclude = selectSide === 'A' ? right.id : left.id
    const candidates = Array.from(
      new Map([current, ...archive.items].map((w) => [w.id, w])).values(),
    ).filter((w) => w.id !== exclude)
    return UIColumn(
      label('Choose source ' + selectSide, 17),
      UIScrollable(
        UIColumn(
          ...candidates.map((w) =>
            action(w.name, () => {
              if (selectSide === 'A') left = w
              else right = w
              stopSound()
              hybrid = null
              makeHybrid()
              selectSide = ''
              draw()
            }),
          ),
        ).style({ gap: 5 }),
      ).style({ height: 115 }),
      action('Back', () => {
        selectSide = ''
        draw()
      }),
    ).style({ gap: 5 })
  }
  const pct = label('', 13, accent)
  const update = () => {
    pct.text =
      Math.round(100 * (1 - ratio)) +
      '% A   /   ' +
      Math.round(100 * ratio) +
      '% B'
  }
  update()
  return UIColumn(
    row(
      action('A · ' + left.name, () => {
        selectSide = 'A'
        draw()
      }),
      action('B · ' + right.name, () => {
        selectSide = 'B'
        draw()
      }),
    ),
    pct,
    slider('Blend', ratio, (v) => {
      ratio = v
      makeHybrid()
      update()
    }),
    modes(hybrid),
    row(
      action(
        'Save hybrid',
        () => {
          guard(() => {
            archive.save(hybrid)
            lab(hybrid)
            notice = 'Hybrid saved to Archive'
            draw()
          })
        },
        true,
      ),
      files.has(left.id) ? action('Play A', () => play(left)) : null,
      files.has(right.id) ? action('Play B', () => play(right)) : null,
      action('Back', back),
    ),
  ).style({ gap: 5 })
}
function archiveRow(w: Work) {
  const thumb = UIRow(
    ...Array.from({ length: 24 }, (_, i) =>
      UIBox().style({
        width: 2,
        height: 2 + w.g.levels[Math.round((i * 127) / 23)] * 36,
        bgColor: inks[w.p.palette],
        borderRadius: 1,
      }),
    ),
  ).style({ height: 42, gap: 1, alignItems: 'center' })
  const title = UIButton(
    UIRow(
      thumb,
      UIColumn(
        label(w.name, 17),
        footerInfo(
          w.kind.toUpperCase() +
            '   /   ' +
            w.g.duration.toFixed(1) +
            ' s   /   ' +
            new Date(w.date).toISOString().slice(0, 10),
        ),
      ).style({ gap: 3, flexShrink: 1 }),
    ).style({ gap: 13, alignItems: 'center' }),
  ).onClick(() => lab(w, true))
  let controls: UINodeChild
  if (editId === w.id) {
    const input = UIInput({
      placeholder: 'Work title',
      color: paper,
      bgColor: '#232432',
      height: 44,
      px: 10,
    })
      .named('Work title')
      .onChange((v) => {
        draftName = v
      })
    input.value = draftName
    controls = UIColumn(
      input,
      row(
        action('Apply', () =>
          guard(() => {
            if (!draftName.trim()) {
              notice = 'Enter a title.'
              draw()
              return
            }
            const name = draftName.trim().slice(0, 56)
            archive.save({ ...w, name })
            if (current?.id === w.id) current.name = name
            editId = ''
            draw()
          }),
        ),
        action('Cancel', () => {
          editId = ''
          draw()
        }),
      ),
    )
  } else if (deleteId === w.id)
    controls = row(
      label('Delete this work?', 14),
      action('Delete', () =>
        guard(() => {
          archive.remove(w.id)
          if (current?.id === w.id) current = null
          cleanFiles()
          deleteId = ''
          draw()
        }),
      ),
      action('Keep', () => {
        deleteId = ''
        draw()
      }),
    )
  else
    controls = row(
      action('Rename', () => {
        editId = w.id
        deleteId = ''
        draftName = w.name
        draw()
      }),
      action('Remove', () => {
        deleteId = w.id
        editId = ''
        draw()
      }),
    )
  return UIColumn(title, controls).style({
    gap: 9,
    p: 15,
    bgColor: panel,
    borderRadius: 15,
  })
}
function drawArchive() {
  const old = archiveScreen
  const cards = archive.items.map(archiveRow)
  archiveScreen = UIScreen(
    heading(),
    notice || archive.issue ? footerInfo(notice || archive.issue) : null,
    UIScrollable(
      UIColumn(
        ...(cards.length
          ? cards
          : [
              label('Your first sound belongs here.', 22),
              footerInfo('Record a sound or open a demo study, then tap Save.'),
              action('Create a work', home, true),
            ]),
      ).style({ gap: 13 }),
    ).style({ flexGrow: 1, flexBasis: 0 }),
    row(
      action('Capture', home),
      current ? action('Laboratory', () => lab(current)) : null,
    ),
  )
    .style({
      bgColor: dark,
      pt: 'safe-top',
      pb: 'safe-bottom',
      px: 18,
      gap: 16,
    })
    .named('archive')
    .onBack(back)
  archiveScreen.open()
  old?.destroy()
}
function draw() {
  if (page === 'Archive') {
    drawArchive()
    return
  }
  const head = UIWidget(heading())
    .style({ top: 0, left: 0, right: 0, pt: 'safe-top', px: 19, pb: 6 })
    .onLayout((box) => {
      insetTop = box.height
    })
  live = label('', 12, '#90E1DF')
  const viewControls =
    page === 'Capture'
      ? null
      : row(
          action('−', () => stage.magnify(-0.15)),
          action('+', () => stage.magnify(0.15)),
          action('Reset view', () => stage.reset()),
          label('Drag to rotate', 12, muted),
        )
  const body =
    page === 'Capture'
      ? capturePanel()
      : page === 'Laboratory'
        ? labPanel()
        : fusionPanel()
  const foot = UIWidget(
    viewControls,
    playing ? live : null,
    notice ? label(notice, 13, '#F6CDAB') : null,
    UIColumn(body).style({ p: 12, bgColor: panel, borderRadius: 19, mb: 8 }),
  )
    .style({ left: 0, right: 0, bottom: 0, pb: 'safe-bottom', px: 12, gap: 6 })
    .onLayout((box) => {
      insetBottom = box.height
    })
  const old = stage.scene.widgets.list.slice()
  stage.scene.widgets(head, foot)
  for (const widget of old) widget.destroy()
}
function frame() {
  if (page === 'Archive' || app.state === 'background') return
  let amplitude = 0,
    progress = -1
  if (capture.state === 'recording') {
    const seconds = clamp((Date.now() - capture.started) / 1000, 0, 10)
    amplitude = Math.sqrt(clamp(capture.level))
    elapsed.text = seconds.toFixed(1) + ' / 10 s'
    meter.style({ width: `${clamp(amplitude) * 100}%` })
  } else if (playing && player) {
    progress = clamp(player.time / playing.g.duration)
    amplitude = playing.g.levels[Math.round(progress * 127)]
    live.text =
      'Resonance    ' +
      player.time.toFixed(1) +
      ' / ' +
      playing.g.duration.toFixed(1) +
      ' s'
  }
  stage.setInsets(insetTop, insetBottom)
  stage.frame(amplitude, progress)
}
app.setOrientation('portrait')
app.addEventListener('pause', () => {
  stopSound()
  if (capture.state !== 'idle') capture.cancel()
  else if (page !== 'Archive') draw()
})
stage.scene.onBack(back)
draw()
stage.scene.open()
frame()
setInterval(frame, 33)
