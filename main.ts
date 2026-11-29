import { Capture } from './audio'
import { Archive, create, Work } from './archive'
import { clamp, demo, fuse, Genome } from './genome'
import { initial, mutate } from './surface'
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

type Page = 'Запись' | 'Мастерская' | 'Смешение' | 'Архив'
let page: Page = 'Запись',
  tuning = false,
  sculpting = false
let editBaseline: Genome = null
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
let archiveReturn: Page = 'Запись'
let player: AudioPlayer = null,
  secondPlayer: AudioPlayer = null,
  playing: Work = null,
  editedPlayback = false,
  fusionPlayback = false,
  playbackStart = 0,
  playbackParts = 0,
  completedParts = 0
const stage = new Stage(idle, initial())
let live = label(''),
  meter = UIBox(),
  elapsed = label('')
let archiveScreen: UIScreen = null
let insetTop = 100,
  insetBottom = 220
const capture = new Capture(
  () => {
    if (page === 'Запись') draw()
  },
  (g, file) => {
    current = create(
      'Голос ' + new Date().toISOString().slice(11, 19),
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
  if (secondPlayer) secondPlayer.stop()
  player = null
  secondPlayer = null
  playing = null
  editedPlayback = false
  fusionPlayback = false
  playbackParts = 0
  completedParts = 0
}
function play(w: Work) {
  if (playing?.id === w.id && !editedPlayback) {
    stopSound()
    draw()
    return
  }
  stopSound()
  const file = files.get(w.id)?.file
  if (!file) {
    notice = 'Исходная запись доступна только в текущем сеансе.'
    draw()
    return
  }
  try {
    const active = new AudioPlayer(file)
    player = active
    playing = w
    editedPlayback = false
    active.addEventListener('completed', () => {
      if (player === active) {
        stopSound()
        draw()
      }
    })
    active.play()
  } catch (e) {
    stopSound()
    notice = 'Не удалось воспроизвести запись. ' + String(e)
  }
  draw()
}
function playEdited(w: Work) {
  const done = (active: AudioPlayer) => {
    if (player !== active && secondPlayer !== active) return
    completedParts++
    if (completedParts >= playbackParts) {
      stopSound()
      draw()
    }
  }
  stopSound()
  try {
    if (w.kind === 'fusion') {
      const [idA, idB] = w.parents || []
      const fileA = files.get(idA)?.file
      const fileB = files.get(idB)?.file
      if (!fileA || !fileB) {
        notice = 'Для микса нужны обе записи из текущего сеанса.'
        draw()
        return
      }
      player = new AudioPlayer(fileA)
      secondPlayer = new AudioPlayer(fileB)
      fusionPlayback = true
      const mix = clamp(w.ratio ?? 0.5)
      player.volume = Math.cos((mix * Math.PI) / 2) * 0.48
      secondPlayer.volume = Math.sin((mix * Math.PI) / 2) * 0.48
      playbackParts = 2
      playbackStart = Date.now()
      player.addEventListener('completed', () => done(player))
      secondPlayer.addEventListener('completed', () => done(secondPlayer))
      player.play()
      secondPlayer.play()
    } else {
      const file = files.get(w.id)?.file
      if (!file) {
        notice = 'Исходная запись недоступна. Запишите звук ещё раз.'
        draw()
        return
      }
      player = new AudioPlayer(file)
      player.volume = 0.48
      playbackParts = 1
      player.addEventListener('completed', () => done(player))
      player.play()
    }
    playing = w
    editedPlayback = true
  } catch (e) {
    stopSound()
    notice = 'Не удалось воспроизвести изменённый звук. ' + String(e)
  }
  draw()
}
function guard(fn: () => void) {
  try {
    fn()
  } catch (e) {
    notice = 'Не удалось сохранить изменения. ' + String(e)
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
  const wasArchive = page === 'Архив'
  page = next
  notice = ''
  selectSide = ''
  editId = ''
  deleteId = ''
  sculpting = false
  stage.setEditor(false)
  if (capture.state !== 'idle') capture.cancel()
  stopSound()
  if (next === 'Архив')
    archiveReturn = wasArchive
      ? archiveReturn
      : current
        ? 'Мастерская'
        : 'Запись'
  draw()
  if (wasArchive && next !== 'Архив') {
    stage.scene.open()
    archiveScreen?.destroy()
    archiveScreen = null
  }
}
function home() {
  switchTo('Запись')
  stage.object(idle, initial(), true)
}
function lab(w: Work, birth = false) {
  current = JSON.parse(JSON.stringify(w))
  cleanFiles()
  tuning = false
  sculpting = false
  switchTo('Мастерская')
  stage.object(current.g, current.p, birth)
}
function save(w: Work) {
  guard(() => {
    archive.save(w)
    notice = 'Сохранено в архив'
    draw()
  })
}
function makeHybrid() {
  const g = fuse(left.g, right.g, ratio)
  if (!hybrid) hybrid = create('Звуковой гибрид', g, 'fusion')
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
    notice = 'Сохрани вторую работу, чтобы смешать две записи.'
    draw()
    return
  }
  left = current
  right = other
  ratio = 0.5
  hybrid = null
  makeHybrid()
  switchTo('Смешение')
}
function back() {
  if (page === 'Архив') {
    if (archiveReturn === 'Мастерская' && current) lab(current)
    else home()
  } else if (page === 'Смешение') lab(current)
  else if (page === 'Мастерская') home()
  else if (capture.state !== 'idle') capture.cancel()
}
function heading() {
  const tag = label('ECHOES', 13, accent).style({
    fontWeight: 700,
    letterSpacing: 3,
  })
  const title =
    page === 'Запись'
      ? 'Голос становится скульптурой.'
      : page === 'Мастерская'
        ? current.name
        : page === 'Смешение'
          ? 'Смешение'
          : 'Архив'
  return UIColumn(
    tag,
    label(title, page === 'Запись' ? 28 : 32).style({
      fontWeight: 600,
      lineClamp: page === 'Запись' ? 2 : 1,
    }),
    label(
      page === 'Запись'
        ? 'Студия звуковых скульптур'
        : page === 'Архив'
          ? 'Коллекция звуков'
          : page === 'Смешение'
            ? 'Объедините две звуковые формы'
            : ({ voice: 'ГОЛОС', demo: 'ДЕМО', fusion: 'МИКС' })[current.kind] +
              '   /   ' +
              current.g.duration.toFixed(1) +
              ' с',
      13,
      muted,
    ),
  ).style({ gap: 5, pt: 14 })
}
function footerInfo(msg: string) {
  return label(msg, 13, muted)
}
const studioControlStyle = { flexGrow: 1, flexBasis: '46%' as const, height: 46 }
function studioAction(text: string, fn: () => void, primary = false) {
  return action(text, fn, primary).style(studioControlStyle)
}
function capturePanel() {
  const state = capture.state
  elapsed = label('0,0 / 10 с', 14)
  meter = UIBox().style({ width: 2, height: 4, bgColor: '#F43F5E' })
  if (state !== 'idle') {
    return UIColumn(
      row(
        label(
          state === 'starting'
            ? 'Подключаем микрофон'
            : state === 'finishing'
              ? 'Создаём скульптуру'
              : '●  Идёт запись',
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
          'Готово',
          () => {
            void capture.finish()
          },
          true,
        ),
        action('Отмена', () => capture.cancel()),
      ),
    ).style({ gap: 12 })
  }
  return UIColumn(
    action(
      '●   Записать звук',
      () => {
        notice = ''
        void capture.start()
      },
      true,
    ).style({ height: 52 }),
    action('Архив', () => switchTo('Архив')).style({ height: 52 }),
    current ? action('Последняя работа', () => lab(current)) : null,
  ).style({ gap: 9 })
}
function palette(w: Work) {
  const names = ['Ирис', 'Лагуна', 'Янтарь']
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
      ).style({
        borderBottomWidth: 2,
        borderColor: inks[i],
        flexGrow: 1,
        flexBasis: '30%' as const,
        height: 44,
      }),
    ),
  )
}
function sourcePlayback(w: Work) {
  if (files.has(w.id))
    return action(playing?.id === w.id && !editedPlayback ? 'Остановить' : 'Исходная запись', () =>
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
          ? action('Воспроизвести ' + (i ? 'Б' : 'А'), () => play(src))
          : null,
      ),
      parents.some((s) => s && files.has(s.id))
        ? null
        : footerInfo('Смешение форм · аудиозаписи недоступны'),
    )
  }
  return footerInfo(
    w.kind === 'demo'
      ? 'Демо-скульптура'
      : 'После перезапуска исходная запись недоступна',
  )
}
function labPanel() {
  if (sculpting)
    return UIColumn(
      footerInfo('Проведи вдоль скульптуры, чтобы выбрать участок. Влево — сузить, вправо — расширить.'),
      sourcePlayback(current).style(studioControlStyle),
      row(
        studioAction(playing?.id === current.id && editedPlayback ? 'Остановить звук' : 'Слушать изменённый звук', () => {
          if (playing?.id === current.id && editedPlayback) {
            stopSound()
            draw()
          } else playEdited(current)
        }, true),
        studioAction('Отменить правки', () => {
          current.g = JSON.parse(JSON.stringify(editBaseline))
          stage.object(current.g, current.p)
          draw()
        }),
        studioAction('Завершить правку', () => {
          sculpting = false
          stage.setEditor(false)
          draw()
        }, true),
      ),
    ).style({ gap: 8 })
  if (tuning)
    return UIColumn(
      ...(['twist', 'complexity', 'energy'] as const).map((key) =>
        slider(({ twist: 'Виток', complexity: 'Рельеф', energy: 'Выраженность' })[key], current.p[key], (v) => {
          current.p[key] = v
          stage.object(current.g, current.p)
        }),
      ),
      palette(current),
      row(
        studioAction('Случайный вариант', () => {
          current.p = mutate(current.p)
          stage.object(current.g, current.p)
          draw()
        }),
        studioAction('Сбросить', () => {
          current.p = initial()
          stage.object(current.g, current.p)
          draw()
        }),
        studioAction(
          'Готово',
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
            '% Б',
        )
      : null,
    row(
      studioAction('Редактировать скульптуру', () => {
        editBaseline = JSON.parse(JSON.stringify(current.g))
        sculpting = true
        stage.setEditor(true, (position, amount) => {
          const levels = current.g.levels
          const center = Math.round(clamp(position) * (levels.length - 1))
          const radius = 5
          for (let i = Math.max(0, center - radius); i <= Math.min(levels.length - 1, center + radius); i++) {
            const falloff = 1 - Math.abs(i - center) / (radius + 1)
            const delta = amount * falloff
            levels[i] = clamp(levels[i] + delta)
            const tone = current.g.tones[i]
            if (tone !== null) current.g.tones[i] = clamp(tone + delta * 0.5)
          }
          stage.object(current.g, current.p)
        })
        draw()
      }),
      studioAction(playing?.id === current.id && editedPlayback ? 'Остановить звук' : 'Слушать изменённый звук', () => {
        if (playing?.id === current.id && editedPlayback) {
          stopSound()
          draw()
        } else playEdited(current)
      }),
      studioAction('Прослушать форму', () => stage.preview(current.g.duration)),
      studioAction('Настройки', () => {
        tuning = true
        draw()
      }),
      studioAction('Смешать', fusion),
      studioAction('Сохранить', () => save(current), true),
    ),
    row(
      sourcePlayback(current).style(studioControlStyle),
      studioAction('Запись', home),
      studioAction('Архив', () => switchTo('Архив')),
    ),
  ).style({ gap: 8 })
}
function fusionPanel() {
  if (selectSide) {
    const exclude = selectSide === 'А' ? right.id : left.id
    const candidates = Array.from(
      new Map([current, ...archive.items.filter((w) => w.kind !== 'demo')].map((w) => [w.id, w])).values(),
    ).filter((w) => w.id !== exclude && w.kind !== 'demo')
    return UIColumn(
      label('Выбери источник ' + (selectSide === 'А' ? 'А' : 'Б'), 17),
      UIScrollable(
        UIColumn(
          ...candidates.map((w) =>
            action(w.name, () => {
              if (selectSide === 'А') left = w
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
      action('Назад', () => {
        selectSide = ''
        draw()
      }),
    ).style({ gap: 5 })
  }
  const pct = label('', 13, accent)
  const update = () => {
    pct.text =
      Math.round(100 * (1 - ratio)) +
      '% А   /   ' +
      Math.round(100 * ratio) +
      '% Б'
  }
  update()
  return UIColumn(
    footerInfo(left.name + '  ×  ' + right.name).style({ lineClamp: 1 }),
    row(
      studioAction('Выбрать А', () => {
        selectSide = 'А'
        draw()
      }),
      studioAction('Выбрать Б', () => {
        selectSide = 'Б'
        draw()
      }),
    ),
    pct,
    slider('Смешение', ratio, (v) => {
      ratio = v
      makeHybrid()
      update()
    }),
    row(
      files.has(left.id) ? studioAction('Слушать А', () => play(left)) : null,
      files.has(right.id) ? studioAction('Слушать Б', () => play(right)) : null,
    ),
    row(
      studioAction(
        'Сохранить гибрид',
        () => {
          guard(() => {
            archive.save(hybrid)
            lab(hybrid)
            notice = 'Гибрид сохранён в архив'
            draw()
          })
        },
        true,
      ),
      studioAction('Назад', back),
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
          ({ voice: 'ГОЛОС', demo: 'ДЕМО', fusion: 'МИКС' })[w.kind] +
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
      placeholder: 'Название работы',
      color: paper,
      bgColor: '#232432',
      height: 44,
      px: 10,
    })
      .named('Название работы')
      .onChange((v) => {
        draftName = v
      })
    input.value = draftName
    controls = UIColumn(
      input,
      row(
        action('Применить', () =>
          guard(() => {
            if (!draftName.trim()) {
              notice = 'Введи название.'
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
        action('Отмена', () => {
          editId = ''
          draw()
        }),
      ),
    )
  } else if (deleteId === w.id)
    controls = row(
      label('Удалить эту работу?', 14),
      action('Удалить', () =>
        guard(() => {
          archive.remove(w.id)
          if (current?.id === w.id) current = null
          cleanFiles()
          deleteId = ''
          draw()
        }),
      ),
      action('Оставить', () => {
        deleteId = ''
        draw()
      }),
    )
  else
    controls = row(
      action('Переименовать', () => {
        editId = w.id
        deleteId = ''
        draftName = w.name
        draw()
      }),
      action('Удалить', () => {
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
  const cards = archive.items.filter((w) => w.kind !== 'demo').map(archiveRow)
  archiveScreen = UIScreen(
    heading(),
    notice || archive.issue ? footerInfo(notice || archive.issue) : null,
    UIScrollable(
      UIColumn(
        ...(cards.length
          ? cards
          : [
              label('Здесь появится твоя первая работа.', 22),
              footerInfo('Запиши звук, измени скульптуру и нажми «Сохранить».'),
              action('Создать работу', home, true),
            ]),
      ).style({ gap: 13 }),
    ).style({ flexGrow: 1, flexBasis: 0 }),
    row(
      action('Запись', home),
      current ? action('Мастерская', () => lab(current)) : null,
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
  if (page === 'Архив') {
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
    page === 'Запись'
      ? null
      : row(
          action('−', () => stage.magnify(-0.15)),
          action('+', () => stage.magnify(0.15)),
          action('Сбросить ракурс', () => stage.reset()),
          label('Проведи, чтобы повернуть', 12, muted),
        )
  const body =
    page === 'Запись'
      ? capturePanel()
      : page === 'Мастерская'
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
  if (page === 'Архив' || app.state === 'background') return
  let amplitude = 0,
    progress = -1
  if (capture.state === 'recording') {
    const seconds = clamp((Date.now() - capture.started) / 1000, 0, 10)
    amplitude = Math.sqrt(clamp(capture.level))
    elapsed.text = seconds.toFixed(1).replace('.', ',') + ' / 10 с'
    meter.style({ width: `${clamp(amplitude) * 100}%` })
  } else if (playing && player) {
    const time = fusionPlayback
      ? (Date.now() - playbackStart) / 1000
      : player.time
    progress = clamp(time / playing.g.duration)
    amplitude = playing.g.levels[Math.round(progress * 127)]
    if (editedPlayback && playing.id === current?.id) {
      const index = Math.round(progress * (current.g.levels.length - 1))
      const original = files.get(current.id)?.work.g
      const base = original?.levels[index] ?? editBaseline?.levels[index] ?? current.g.levels[index]
      const ratio = current.g.levels[index] / Math.max(0.04, base)
      const gain = clamp(0.48 * Math.pow(ratio, 4), 0.015, 1)
      if (fusionPlayback) {
        const mix = clamp(current.ratio ?? 0.5)
        player.volume = Math.cos((mix * Math.PI) / 2) * gain
        if (secondPlayer) secondPlayer.volume = Math.sin((mix * Math.PI) / 2) * gain
      } else player.volume = gain
    }
    live.text =
      'Звучание    ' +
      time.toFixed(1).replace('.', ',') +
      ' / ' +
      playing.g.duration.toFixed(1) +
      ' с'
  }
  stage.setInsets(insetTop, insetBottom)
  stage.frame(amplitude, progress)
}
app.setOrientation('portrait')
app.addEventListener('pause', () => {
  stopSound()
  if (capture.state !== 'idle') capture.cancel()
  else if (page !== 'Архив') draw()
})
stage.scene.onBack(back)
draw()
stage.scene.open()
frame()
setInterval(frame, 33)
