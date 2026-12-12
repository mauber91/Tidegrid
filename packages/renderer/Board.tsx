import { useCallback, useEffect, useRef, useState, useId, useMemo } from 'react'
import type { BoardProps, Kind, Tower } from '../shared/index.ts'
import './board.css'
import { routes } from '../simulation/index.ts'

import { boardSize } from '../shared/index.ts'
const RADIUS: Record<Kind, number> = { post: 0, beacon: 2.5, chime: 2.25, eddy: 2.5 }
const COLORS = { mint: '#7fffd4', coral: '#ff765f', ink: '#082a3a', pale: '#d8fff2' }
type Point = { x: number; y: number }

function drawTower(
  ctx: CanvasRenderingContext2D,
  tower: Tower,
  x: number,
  y: number,
  selected: boolean,
  mini: boolean,
) {
  ctx.save()
  ctx.translate(x + 0.5, y + 0.53)
  const s = mini ? 0.78 : 1
  ctx.scale(s, s)
  ctx.shadowColor = tower.kind === 'eddy' ? '#65eacb' : '#071d2b'
  ctx.shadowBlur = 0.18
  ctx.shadowOffsetY = 0.1
  // Stone foundation and brass lower ring
  ctx.fillStyle = '#193d4a'
  ctx.beginPath()
  ctx.ellipse(0, 0.23, 0.34, 0.18, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#45a99c'
  ctx.beginPath()
  ctx.ellipse(0, 0.17, 0.31, 0.15, 0, 0, Math.PI * 2)
  ctx.fill()
  if (tower.kind === 'post') {
    ctx.fillStyle = '#c5a878'
    ctx.beginPath()
    ctx.roundRect(-0.13, -0.3, 0.26, 0.48, 0.04)
    ctx.fill()
    ctx.fillStyle = '#e1c693'
    ctx.beginPath()
    ctx.moveTo(-0.2, -0.3)
    ctx.lineTo(0, -0.48)
    ctx.lineTo(0.2, -0.3)
    ctx.closePath()
    ctx.fill()
  } else if (tower.kind === 'beacon') {
    ctx.fillStyle = '#c9d8c8'
    ctx.beginPath()
    ctx.moveTo(-0.18, 0.13)
    ctx.lineTo(-0.13, -0.29)
    ctx.lineTo(0.13, -0.29)
    ctx.lineTo(0.18, 0.13)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#fa7454'
    ctx.fillRect(-0.14, -0.13, 0.28, 0.07)
    ctx.fillRect(-0.16, 0.01, 0.32, 0.06)
    ctx.fillStyle = '#f5d895'
    ctx.fillRect(-0.17, -0.35, 0.34, 0.09)
    ctx.fillStyle = '#ffedb3'
    ctx.beginPath()
    ctx.arc(0, -0.39, 0.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowColor = '#80ffe0'
    ctx.shadowBlur = 7
    ctx.strokeStyle = '#a6ffe9'
    ctx.lineWidth = 0.035
    ctx.beginPath()
    ctx.arc(0, -0.39, 0.16, 0, Math.PI * 2)
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.fillStyle = '#ddf7e9'
    ctx.beginPath()
    ctx.moveTo(-0.02, -0.39)
    ctx.lineTo(-0.46, -0.52)
    ctx.lineTo(-0.02, -0.48)
    ctx.closePath()
    ctx.fill()
  } else if (tower.kind === 'chime') {
    ctx.fillStyle = '#91aeb0'
    ctx.beginPath()
    ctx.moveTo(-0.19, 0.14)
    ctx.lineTo(-0.16, -0.27)
    ctx.lineTo(0.16, -0.27)
    ctx.lineTo(0.19, 0.14)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#e5d5a4'
    ctx.lineWidth = 0.045
    for (const dx of [-0.13, 0, 0.13]) {
      ctx.beginPath()
      ctx.moveTo(dx, -0.28)
      ctx.lineTo(dx, -0.43)
      ctx.stroke()
      ctx.fillStyle = '#f6d68f'
      ctx.beginPath()
      ctx.arc(dx, -0.45, 0.055, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#f1d69b'
    ctx.fillRect(-0.22, -0.31, 0.44, 0.07)
  } else {
    ctx.fillStyle = '#1b6470'
    ctx.beginPath()
    ctx.ellipse(0, -0.06, 0.23, 0.28, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#72f1d3'
    ctx.lineWidth = 0.055
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.ellipse(0, -0.06, 0.13 + i * 0.07, 0.19 + i * 0.08, 0, 0.1, 2.7)
      ctx.stroke()
    }
    ctx.fillStyle = '#b7fff0'
    ctx.beginPath()
    ctx.arc(0, -0.08, 0.07, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
  if (tower.tier === 2) {
    ctx.strokeStyle = '#ffe8a5'
    ctx.lineWidth = 0.035
    ctx.beginPath()
    ctx.arc(0, -0.08, 0.31, 0, Math.PI * 2)
    ctx.stroke()
  }
  if (selected) {
    ctx.strokeStyle = COLORS.mint
    ctx.lineWidth = 0.045
    ctx.setLineDash([0.09, 0.055])
    ctx.beginPath()
    ctx.arc(0, -0.06, 0.42, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}
function drawBoat(
  ctx: CanvasRenderingContext2D,
  hull: string,
  x: number,
  y: number,
  hit: boolean,
  time: number,
  mini: boolean,
  angle: number,
) {
  const scale = mini ? 0.58 : 1
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle + Math.sin(time / 480 + x) * 0.035)
  ctx.scale(scale, scale)
  ctx.fillStyle = '#79d7e9aa'
  ctx.beginPath()
  ctx.moveTo(-0.23, 0)
  ctx.lineTo(-0.65, 0.19)
  ctx.lineTo(-0.48, 0)
  ctx.lineTo(-0.65, -0.19)
  ctx.closePath()
  ctx.fill()
  ctx.shadowColor = hit ? '#75caff' : '#ff604f'
  ctx.shadowBlur = hit ? 9 : 4
  if (hull === 'barge') ctx.scale(1.1, 1.5)
  if (hull === 'glider') ctx.scale(0.9, 0.72)
  ctx.fillStyle = hull === 'barge' ? '#b54f4c' : hull === 'glider' ? '#ff8b5e' : '#f16a57'
  ctx.beginPath()
  ctx.moveTo(-0.34, -0.15)
  ctx.lineTo(0.25, -0.15)
  ctx.lineTo(0.4, 0)
  ctx.lineTo(0.25, 0.15)
  ctx.lineTo(-0.34, 0.15)
  ctx.lineTo(-0.25, 0)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#ffc18b'
  ctx.beginPath()
  ctx.moveTo(-0.12, -0.09)
  ctx.lineTo(0.17, -0.09)
  ctx.lineTo(0.27, 0)
  ctx.lineTo(-0.12, 0.09)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#fff4df'
  ctx.beginPath()
  ctx.arc(0.04, 0, 0.035, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function Board({
  towers,
  paths,
  gate,
  lane,
  tick,
  selected,
  tool,
  onCell,
  arena,
  onStroke,
  onPreview,
  mini = false,
  showPaths = true,
  paused = false,
}: BoardProps) {
  const { cols: COLS, rows: ROWS, gates, exit } = boardSize(arena)
  function cellCenter(cell: number): Point {
    return { x: (cell % COLS) + 0.5, y: Math.floor(cell / COLS) + 0.5 }
  }
  function linePath(ctx: CanvasRenderingContext2D, path: number[], offset = 0.5) {
    if (!path.length) return
    const first = cellCenter(path[0])
    ctx.beginPath()
    ctx.moveTo(first.x, first.y)
    for (let i = 1; i < path.length; i++) {
      const p = cellCenter(path[i])
      ctx.lineTo(p.x, p.y)
    }
    ctx.lineWidth = offset
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
  }
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef(0)
  const hoverRef = useRef<number | null>(null)
  const uid = useId()
  const previous = useRef<{ tick: number; positions: Map<number, number> }>({
    tick: -1,
    positions: new Map(),
  })
  const motion = useRef({ from: new Map<number, number>(), start: 0, duration: 0 })
  const drag = useRef<{ id: number; cells: number[] } | null>(null)
  const [stroke, setStroke] = useState<number[]>([])
  const [hover, setHover] = useState<number | null>(null)
  const [focus, setFocus] = useState(selected ?? COLS + 1)
  const [size, setSize] = useState({ width: 0, height: 0, dpr: 1 })
  const preview = useMemo(() => {
    if (!tool || mini || (hover === null && !stroke.length)) return null
    const cells = (stroke.length ? stroke : [hover!]).filter((c) => !towers.some((t) => t.cell === c))
    if (!cells.length) return null
    try {
      return routes([...towers, ...cells.map((cell) => ({ kind: tool, cell, tier: 1 as const }))], arena)
    } catch {
      return null
    }
  }, [tool, mini, hover, towers, stroke, arena])
  const previewLength = preview ? preview[gate].length - 1 : null
  useEffect(() => {
    onPreview?.(previewLength)
  }, [onPreview, previewLength])
  useEffect(() => {
    drag.current = null
    setStroke([])
    markHover(null)
  }, [tool, arena, gate])
  const activePath = (preview ?? paths)[gate]
  const activeCell = lane?.path ?? activePath
  const markHover = useCallback((cell: number | null) => {
    hoverRef.current = cell
    setHover(cell)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const resize = () => {
      const r = canvas.getBoundingClientRect()
      setSize({ width: r.width, height: r.height, dpr: Math.min(window.devicePixelRatio || 1, 2) })
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !size.width || !size.height) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (canvas.width !== Math.round(size.width * size.dpr)) canvas.width = Math.round(size.width * size.dpr)
    if (canvas.height !== Math.round(size.height * size.dpr))
      canvas.height = Math.round(size.height * size.dpr)
    const cw = size.width / COLS,
      ch = size.height / ROWS

    if (lane && tick !== previous.current.tick) {
      const dt = tick - previous.current.tick
      motion.current = {
        from: previous.current.positions,
        start: performance.now(),
        duration: dt > 0 && dt <= 2 ? dt * 50 : 0,
      }
      previous.current = { tick, positions: new Map(lane.boats.map((b) => [b.id, b.z])) }
    }
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const render = (timestamp: number) => {
      ctx.setTransform(size.dpr * cw, 0, 0, size.dpr * ch, 0, 0)
      // Deep blue water with a gentle vertical current and animated reflected ribbons.
      const ocean = ctx.createLinearGradient(0, 0, COLS, ROWS)
      ocean.addColorStop(0, '#103c50')
      ocean.addColorStop(0.46, '#0d3448')
      ocean.addColorStop(1, '#09283d')
      ctx.fillStyle = ocean
      ctx.fillRect(0, 0, COLS, ROWS)
      for (let row = 0; row < ROWS; row++)
        for (let col = 0; col < COLS; col++) {
          const x = col,
            y = row
          ctx.fillStyle = (row + col) % 2 ? 'rgba(66,156,161,.055)' : 'rgba(4,26,42,.1)'
          ctx.fillRect(x, y, 1, 1)
          ctx.strokeStyle = 'rgba(116,217,210,.15)'
          ctx.lineWidth = 0.012
          ctx.strokeRect(x + 0.035, y + 0.035, 0.93, 0.93)
          const phase = timestamp / 1700 + row * 0.58 + col * 0.28
          ctx.strokeStyle = 'rgba(145,227,218,.095)'
          ctx.lineWidth = 0.018
          ctx.beginPath()
          ctx.moveTo(x + 0.12, y + 0.27 + Math.sin(phase) * 0.035)
          ctx.bezierCurveTo(
            x + 0.4,
            y + 0.21 + Math.cos(phase) * 0.04,
            x + 0.64,
            y + 0.33 + Math.sin(phase + 1) * 0.04,
            x + 0.9,
            y + 0.25 + Math.cos(phase + 2) * 0.04,
          )
          ctx.stroke()
        }
      // Out-of-play piers at the entrance rows and outlet, integrated into the tile grid.
      for (const c of gates) {
        const p = cellCenter(c)
        ctx.fillStyle = 'rgba(8,23,34,.45)'
        ctx.beginPath()
        ctx.ellipse(p.x, p.y, 0.39, 0.34, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      const drawPath = (path: number[], active: boolean, faint = false) => {
        if (path.length < 2) return
        linePath(ctx, path, active ? 0.18 : 0.105)
        ctx.strokeStyle = active
          ? 'rgba(60,239,190,.22)'
          : faint
            ? 'rgba(157,203,208,.11)'
            : 'rgba(178,226,220,.2)'
        ctx.setLineDash([])
        ctx.stroke()
        linePath(ctx, path, active ? 0.043 : 0.026)
        ctx.strokeStyle = active ? '#9affdf' : 'rgba(184,223,222,.4)'
        ctx.setLineDash(active ? [0.15, 0.12] : [0.045, 0.11])
        ctx.lineDashOffset = active ? -timestamp / 260 : 0
        ctx.stroke()
        ctx.setLineDash([])
        if (active && !mini)
          for (let i = 2; i < path.length - 1; i += 4) {
            const p = cellCenter(path[i]),
              prev = cellCenter(path[i - 1]),
              next = cellCenter(path[i + 1]),
              dx = next.x - prev.x,
              dy = next.y - prev.y
            ctx.save()
            ctx.translate(p.x, p.y)
            ctx.rotate(Math.atan2(dy, dx))
            ctx.fillStyle = 'rgba(205,255,238,.72)'
            ctx.beginPath()
            ctx.moveTo(0.11, 0)
            ctx.lineTo(-0.035, -0.07)
            ctx.lineTo(-0.005, 0)
            ctx.lineTo(-0.035, 0.07)
            ctx.closePath()
            ctx.fill()
            ctx.restore()
          }
      }
      if (showPaths) {
        drawPath((preview ?? paths)[gate === 0 ? 1 : 0], false, true)
        drawPath(activeCell, true)
      }
      // Entrance buoys and the shared outlet beacon.
      for (const [cell, active, label] of [
        [gates[0], gate === 0, 'W'],
        [gates[1], gate === 1, 'E'],
      ] as const) {
        const p = cellCenter(cell)
        ctx.fillStyle = active ? '#9affdf' : '#c2a66f'
        ctx.shadowColor = active ? '#6fffd2' : '#e5c988'
        ctx.shadowBlur = active ? 0.26 : 0.08
        ctx.beginPath()
        ctx.arc(p.x, p.y, 0.29, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.fillStyle = '#092638'
        ctx.font = 'bold .32px sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(label, p.x, p.y)
      }
      const ex = cellCenter(exit)
      ctx.fillStyle = 'rgba(255,197,116,.22)'
      ctx.beginPath()
      ctx.arc(ex.x, ex.y, 0.31, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffd28a'
      ctx.beginPath()
      ctx.arc(ex.x, ex.y, 0.11, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#ffcf75'
      ctx.lineWidth = 0.038
      ctx.beginPath()
      ctx.arc(ex.x, ex.y, 0.3, 0, 2 * Math.PI)
      ctx.stroke()
      ctx.fillStyle = '#ffcf75'
      for (const direction of [-1, 1]) ctx.fillRect(ex.x + direction * 0.39 - 0.035, ex.y - 0.22, 0.07, 0.44)
      // Tower attack radius and the ghost placement preview.
      if (selected !== undefined && !mini) {
        const t = towers.find((item) => item.cell === selected)
        if (t && RADIUS[t.kind]) {
          const p = cellCenter(t.cell)
          ctx.fillStyle = 'rgba(101,239,207,.055)'
          ctx.strokeStyle = 'rgba(142,255,224,.36)'
          ctx.lineWidth = 0.025
          ctx.setLineDash([0.08, 0.07])
          ctx.beginPath()
          ctx.arc(p.x, p.y, RADIUS[t.kind], 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
          ctx.setLineDash([])
        }
      }
      const currentHover = hoverRef.current
      if (currentHover !== null && !mini) {
        const x = currentHover % COLS,
          y = Math.floor(currentHover / COLS),
          valid = !tool || (y > 0 && y < ROWS - 1 && !!preview)
        ctx.fillStyle = valid ? 'rgba(111,255,211,.13)' : 'rgba(255,106,94,.16)'
        ctx.fillRect(x + 0.06, y + 0.06, 0.88, 0.88)
        ctx.strokeStyle = valid ? '#91ffdb' : '#ff806f'
        ctx.lineWidth = 0.04
        ctx.setLineDash([0.12, 0.07])
        ctx.strokeRect(x + 0.08, y + 0.08, 0.84, 0.84)
        ctx.setLineDash([])
        if (tool && valid && !stroke.length)
          drawTower(ctx, { cell: currentHover, kind: tool, tier: 1 }, x, y, false, false)
      }
      if (tool && stroke.length)
        for (const cell of stroke) {
          if (towers.some((t) => t.cell === cell)) continue
          ctx.fillStyle = preview ? 'rgba(105,255,198,.32)' : 'rgba(255,80,70,.38)'
          ctx.fillRect(cell % COLS, Math.floor(cell / COLS), 1, 1)
          drawTower(ctx, { kind: tool, cell, tier: 1 }, cell % COLS, Math.floor(cell / COLS), false, false)
        }
      for (const tower of towers)
        drawTower(ctx, tower, tower.cell % COLS, Math.floor(tower.cell / COLS), selected === tower.cell, mini)
      if (lane) {
        for (const shot of lane.shots) {
          if (tick - shot.tick > 4) continue
          const p = cellCenter(shot.cell),
            i = Math.floor(shot.z / 1000),
            q = cellCenter(lane.path[i]),
            next = cellCenter(lane.path[i + 1]),
            fraction = (shot.z % 1000) / 1000
          q.x += (next.x - q.x) * fraction
          q.y += (next.y - q.y) * fraction
          ctx.save()
          ctx.globalAlpha = Math.max(0.15, 1 - (tick - shot.tick - 1) / 4)
          if (shot.kind === 'chime' || shot.kind === 'eddy') {
            ctx.fillStyle = shot.kind === 'chime' ? '#f7905c55' : '#67c8ff66'
            ctx.beginPath()
            ctx.arc(q.x, q.y, shot.kind === 'chime' ? 1.1 : 0.45, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.strokeStyle = shot.kind === 'chime' ? 'rgba(255,232,168,.85)' : 'rgba(127,255,220,.85)'
          ctx.lineWidth = 0.04
          ctx.beginPath()
          ctx.moveTo(p.x, p.y - 0.28)
          ctx.lineTo(q.x, q.y)
          ctx.stroke()
          ctx.fillStyle = '#fff1b6'
          ctx.beginPath()
          ctx.arc(q.x, q.y, 0.12 + Math.sin(timestamp / 55) * 0.025, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
        for (const boat of lane.boats) {
          const tween = motion.current
          const alpha =
            paused || reduce || !tween.duration
              ? 1
              : Math.min(1, Math.max(0, (timestamp - tween.start) / tween.duration))
          const prevZ = tween.from.get(boat.id) ?? boat.z
          const pz = (prevZ + (boat.z - prevZ) * alpha) / 1000,
            index = Math.min(activeCell.length - 2, Math.floor(pz)),
            a = cellCenter(activeCell[index] ?? activeCell[0] ?? 0),
            b = cellCenter(activeCell[index + 1] ?? activeCell[index] ?? 0),
            f = Math.max(0, Math.min(1, pz - index))
          const x = a.x + (b.x - a.x) * f,
            y = a.y + (b.y - a.y) * f
          const hit = boat.slowUntil > tick
          drawBoat(ctx, boat.hull, x, y, hit, timestamp, mini, Math.atan2(b.y - a.y, b.x - a.x))
          if (!mini && boat.maxHp > 0) {
            ctx.fillStyle = 'rgba(5,20,30,.8)'
            ctx.fillRect(x - 0.25, y - 0.3, 0.5, 0.055)
            ctx.fillStyle = '#ff9483'
            ctx.fillRect(x - 0.25, y - 0.3, 0.5 * Math.max(0, boat.hp / boat.maxHp), 0.055)
          }
        }
      }
      // Quiet, gliding highlights outside the route add a sense of depth.
      if (!mini)
        for (let i = 0; i < 5; i++) {
          const x = (i * 1.83 + 0.4 + timestamp / 7600) % COLS,
            y = (i * 2.61 + 0.7 + Math.sin(timestamp / 1500 + i) * 0.08) % ROWS
          ctx.fillStyle = `rgba(191,255,239,${0.12 + 0.07 * Math.sin(timestamp / 440 + i)})`
          ctx.beginPath()
          ctx.ellipse(x, y, 0.07, 0.018, -0.12, 0, Math.PI * 2)
          ctx.fill()
        }
      if (!paused && !reduce) frameRef.current = requestAnimationFrame(render)
    }
    render(performance.now())
    return () => cancelAnimationFrame(frameRef.current)
  }, [
    towers,
    paths,
    gate,
    lane,
    tick,
    selected,
    tool,
    showPaths,
    mini,
    paused,
    size,
    hover,
    preview,
    stroke,
    arena,
  ])

  const getCell = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const r = event.currentTarget.getBoundingClientRect()
    const x = Math.floor(((event.clientX - r.left) / r.width) * COLS)
    const y = Math.floor(((event.clientY - r.top) / r.height) * ROWS)
    return x >= 0 && x < COLS && y >= 0 && y < ROWS ? y * COLS + x : null
  }
  // Fill skipped cells even when the browser coalesces fast pointer moves.
  const extend = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current,
      cell = getCell(event)
    markHover(cell)
    if (!d || d.id !== event.pointerId || cell === null) return
    const prev = d.cells[d.cells.length - 1]
    if (prev === cell) return
    const x = prev % COLS,
      y = Math.floor(prev / COLS),
      dx = (cell % COLS) - x,
      dy = Math.floor(cell / COLS) - y
    const n = Math.max(Math.abs(dx), Math.abs(dy))
    for (let i = 1; i <= n; i++)
      d.cells.push(Math.round(y + (dy * i) / n) * COLS + Math.round(x + (dx * i) / n))
    setStroke([...new Set(d.cells)])
  }
  const cancelDrag = () => {
    drag.current = null
    setStroke([])
    markHover(null)
  }
  const finish = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current || event.pointerId !== drag.current.id) return
    extend(event)
    const cells = [...new Set(drag.current.cells)]
    cancelDrag()
    if (cells.length === 1) onCell?.(cells[0])
    else onStroke?.(cells)
  }
  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (mini || !event.isPrimary || event.button !== 0) return
    const cell = getCell(event)
    if (cell === null) return
    setFocus(cell)
    if (tool && onStroke && !towers.some((t) => t.cell === cell)) {
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { id: event.pointerId, cells: [cell] }
      setStroke([cell])
      markHover(cell)
    } else onCell?.(cell)
  }
  const onKeyDown = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (mini) return
    let next = focus
    if (event.key === 'ArrowUp') next = Math.max(0, focus - COLS)
    else if (event.key === 'ArrowDown') next = Math.min(COLS * ROWS - 1, focus + COLS)
    else if (event.key === 'ArrowLeft') next = focus % COLS ? focus - 1 : focus
    else if (event.key === 'ArrowRight') next = focus % COLS < COLS - 1 ? focus + 1 : focus
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onCell?.(focus)
      markHover(focus)
      return
    } else if (event.key === 'Escape') {
      markHover(null)
      return
    } else return
    event.preventDefault()
    setFocus(next)
    markHover(next)
  }
  const focused = focus % COLS,
    focusedRow = Math.floor(focus / COLS)
  return (
    <div className={`tg-board${mini ? ' tg-board-mini' : ''}`} style={{ aspectRatio: COLS + ' / ' + ROWS }}>
      <canvas
        ref={canvasRef}
        className="tg-sea-canvas"
        role="grid"
        aria-label={
          mini
            ? 'Miniature tidal canal board'
            : 'Tidal canal board, ' + COLS + ' columns by ' + ROWS + ' rows'
        }
        tabIndex={mini ? -1 : 0}
        onPointerMove={extend}
        onPointerUp={finish}
        onPointerCancel={cancelDrag}
        onLostPointerCapture={() => {
          if (drag.current) cancelDrag()
        }}
        onPointerLeave={() => markHover(null)}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        aria-rowcount={ROWS}
        aria-colcount={COLS}
        aria-activedescendant={`tidegrid-cell-${uid}-${focus}`}
      />
      <div
        className="tg-sr-only"
        id={`tidegrid-cell-${uid}-${focus}`}
        role="gridcell"
        aria-label={`Row ${focusedRow + 1}, column ${focused + 1}`}
      />
    </div>
  )
}
