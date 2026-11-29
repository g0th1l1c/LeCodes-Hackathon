import { clamp } from './genome'
export const dark = '#08090F',
  panel = '#151722',
  muted = '#AAAABB',
  paper = '#F4F4F5',
  accent = '#BAA4FF'
export const label = (s: string, size = 14, color = paper) =>
  UIText(s).style({ fontSize: size, color })
export function action(s: string, fn: () => void, primary = false) {
  return UIButton(label(s, 14, primary ? dark : paper))
    .style({
      bgColor: primary ? accent : '#242532',
      borderRadius: 13,
      px: 12,
      py: 10,
      alignItems: 'center',
      justifyContent: 'center',
      $pressed: { opacity: 0.7 },
    })
    .onClick(fn)
}
export function row(...children: UINodeChild[]) {
  return UIRow(...children).style({
    gap: 7,
    alignItems: 'center',
    flexWrap: 'wrap',
  })
}
export function slider(title: string, value: number, set: (n: number) => void) {
  const number = label(Math.round(value * 100) + '%', 12, accent)
  const fill = UIBox().style({
    height: 4,
    width: `${value * 100}%`,
    bgColor: accent,
    borderRadius: 2,
  })
  const rail = UIButton(
    UIBox(fill).style({
      height: 4,
      bgColor: '#383845',
      borderRadius: 2,
      width: '100%',
      alignItems: 'flex-start',
    }),
  )
    .style({ height: 34, justifyContent: 'center', flexGrow: 1 })
    .named(title + ' ползунок')
  rail.onTouchStart((e) => {
    const rect = rail.getBoundingClientRect()
    if (!rect || !rect.width) return
    const move = (x: number) => {
      const v = clamp((x - rect.left) / rect.width)
      fill.style({ width: `${v * 100}%` })
      number.text = Math.round(v * 100) + '%'
      set(v)
    }
    move(e.clientX)
    e.track({
      claim: true,
      onMove: (p) => move(p.clientX),
      onEnd: (p) => move(p.clientX),
    })
  })
  return UIRow(
    label(title, 13).style({ width: 77 }),
    rail,
    number.style({ width: 43, textAlign: 'right' }),
  ).style({ alignItems: 'center', gap: 8 })
}
