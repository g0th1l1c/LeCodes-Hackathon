import { Genome, clamp } from './genome'
import { Settings, surface } from './surface'

export const inks = ['#BDADFF', '#7FE6D9', '#F5B592']
const pigments = [
  [
    [63, 46, 141],
    [175, 139, 255],
    [133, 255, 235],
  ],
  [
    [28, 84, 123],
    [97, 233, 206],
    [255, 236, 166],
  ],
  [
    [106, 40, 104],
    [255, 144, 108],
    [255, 226, 144],
  ],
]
function coating(p: Settings) {
  const stops = pigments[p.palette],
    data = new Uint8Array(64 * 4)
  for (let i = 0; i < 64; i++) {
    const t = (i / 63) * 2,
      k = Math.min(1, Math.floor(t))
    for (let c = 0; c < 3; c++)
      data[i * 4 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * (t - k)
    data[i * 4 + 3] = 255
  }
  return Material.lit({
    map: Texture.fromPixels(1, 64, data),
    roughness: 0.39,
    metallic: 0.36,
  })
}
export class Stage {
  readonly scene = new Scene({
    skybox: '#08090F',
    environmentIntensity: 24000,
    antialias: 2,
  })
  private mesh: Mesh
  private lamp = Light.point({ intensity: 50000, color: '#83EFFF', range: 6 })
  private mats = new Map<string, Material>()
  private yaw = -18
  private tilt = 13
  private zoom = 1
  private auto = true
  private born = 0
  private changed = 0
  private shape: () => void = null
  private lastBuild = 0
  private clock = 0
  private top = 120
  private bottom = 210
  private editing = false
  private onEdit: ((position: number, amount: number) => void) | null = null
  private previewStarted = 0
  private previewDuration = 0
  setInsets(top: number, bottom: number) {
    this.top = top
    this.bottom = bottom
  }
  constructor(g: Genome, p: Settings) {
    this.mesh = Mesh.from(Geometry.fromData(surface(g, p)), {
      material: this.paint(p),
      name: 'Звуковая скульптура',
    })
    const sun = Light.sun({
      direction: [-0.65, -0.5, -1],
      color: '#FFEDFF',
      intensity: 95000,
      shadowsQuality: 0,
    })
    this.lamp.position = [-1.3, 1, 1]
    this.scene.add(this.mesh, sun, this.lamp)
    this.scene.camera.position = [0, 0, 5]
    this.scene.camera.lookAt([0, 0, 0])
    this.scene.camera.fov = 45
    this.scene.addEventListener('touchstart', (e) => {
      if (this.editing) {
        let x = e.clientX
        e.track({
          onMove: (pos) => {
            const y = clamp((pos.clientY - this.top) / Math.max(1, device.height - this.top - this.bottom))
            const amount = (pos.clientX - x) / Math.max(1, device.width) * 2.2
            x = pos.clientX
            this.onEdit?.(1 - y, amount)
          },
        })
        return
      }
      this.auto = false
      let x = e.clientX,
        y = e.clientY
      e.track({
        onMove: (pos) => {
          this.yaw += (pos.clientX - x) * 0.65
          this.tilt = clamp(this.tilt + (pos.clientY - y) * 0.65, -90, 90)
          x = pos.clientX
          y = pos.clientY
        },
      })
    })
  }
  setEditor(enabled: boolean, onEdit: ((position: number, amount: number) => void) | null = null) {
    this.editing = enabled
    this.onEdit = onEdit
    if (enabled) this.auto = false
  }
  preview(duration: number) {
    this.previewDuration = Math.max(0.5, duration)
    this.previewStarted = Date.now()
    this.auto = true
  }
  private paint(p: Settings) {
    const key = String(p.palette)
    if (!this.mats.has(key)) this.mats.set(key, coating(p))
    return this.mats.get(key)
  }
  object(g: Genome, p: Settings, birth = false) {
    this.shape = () => {
      this.mesh.setGeometry(Geometry.fromData(surface(g, p)))
      this.mesh.material = this.paint(p)
    }
    if (birth) {
      this.born = Date.now()
      this.reset()
    } else this.changed = Date.now()
  }
  reset() {
    this.tilt = 13
    this.yaw = -18
    this.auto = true
    this.zoom = 1
  }
  magnify(by: number) {
    this.zoom = clamp(this.zoom + by, 0.65, 1.6)
  }
  frame(amplitude: number, progress: number) {
    const now = Date.now(),
      dt = clamp((now - this.clock) / 1000, 0, 0.1)
    if (this.previewStarted) {
      const t = (now - this.previewStarted) / (this.previewDuration * 1000)
      if (t >= 1) this.previewStarted = 0
      else progress = t
    }
    this.clock = now
    if (this.shape && now - this.lastBuild >= 65) {
      this.shape()
      this.shape = null
      this.lastBuild = now
    }
    if (this.auto) this.yaw += dt * 10
    const height = Math.max(1, device.height),
      unit = (2 * 5 * Math.tan(Math.PI / 8)) / height
    const gap = Math.max(80, height - this.top - this.bottom)
    const scale = 0.43 * Math.min(gap, device.width) * unit * this.zoom
    const birth = clamp((now - this.born) / 1450),
      eased = 1 - Math.pow(1 - birth, 3)
    const pulse =
      1 +
      0.06 * clamp(amplitude) -
      0.035 * Math.exp(-Math.max(0, now - this.changed) / 180)
    this.mesh.scale = [
      scale * (0.08 + 0.92 * eased) * pulse,
      scale * (0.03 + 0.97 * eased) * pulse,
      scale * (0.08 + 0.92 * eased) * pulse,
    ]
    const cy = ((this.bottom - this.top) * unit) / 2
    this.mesh.position = [0, cy, 0]
    this.mesh.eulerAngles = [this.tilt, this.yaw, -23]
    this.lamp.position = [
      -1.15,
      cy + (progress < 0 ? 0.65 : (progress * 2 - 1) * scale),
      1.1,
    ]
    this.lamp.intensity = 42000 + amplitude * 85000
  }
}
