import type { Snapshot } from '../../packages/shared/index.ts'
export class AudioBus {
  private context?: AudioContext
  private enabled = true
  private last = ''
  private leaks = 0
  private shot = -1
  private unlock = () => {
    if (!this.enabled || !window.AudioContext) return
    try {
      this.context ??= new AudioContext()
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch {
      this.enabled = false
    }
  }
  constructor() {
    document.addEventListener('pointerdown', this.unlock)
    document.addEventListener('keydown', this.unlock)
    window.addEventListener('tidegrid:sound', (event) => {
      this.enabled = Boolean((event as CustomEvent).detail)
      if (this.enabled) {
        this.unlock()
        this.ping(660)
      }
    })
  }
  ping(freq = 410, delay = 0, seconds = 0.09, volume = 0.045) {
    const ctx = this.context
    if (!ctx || !this.enabled || ctx.state !== 'running' || document.hidden) return
    const src = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + delay
    src.type = 'sine'
    src.frequency.setValueAtTime(freq, t)
    src.frequency.exponentialRampToValueAtTime(freq * 0.78, t + seconds)
    gain.gain.setValueAtTime(0.00001, t)
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.007)
    gain.gain.exponentialRampToValueAtTime(0.00001, t + seconds)
    src.connect(gain).connect(ctx.destination)
    src.start(t)
    src.stop(t + seconds + 0.02)
  }
  observe(s: Snapshot, me: number) {
    const phase = s.phase + s.round
    if (this.last !== phase) {
      this.last = phase
      this.leaks = 0
      this.shot = -1
      if (s.phase === 'combat') {
        this.ping(480)
        this.ping(720, 0.13, 0.22)
      }
      if (s.phase === 'finished')
        (s.winners.includes(me) ? [330, 440, 550, 880] : [400, 300, 200]).forEach((v, i) =>
          this.ping(v, i * 0.12, 0.32),
        )
    }
    const lane = s.lanes[me]
    if (s.phase !== 'combat' || !lane) return
    if (lane.leaks > this.leaks) {
      this.leaks = lane.leaks
      this.ping(140, 0, 0.28, 0.08)
    }
    const hit = lane.shots.at(-1)
    if (hit && hit.tick > this.shot) {
      this.shot = hit.tick
      this.ping(290 + hit.cell * 3, 0, 0.06, 0.018)
    }
  }
}
