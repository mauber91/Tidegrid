import { useCallback, useEffect, useRef, useState, useId, useMemo } from 'react'
import type { BoardProps, Kind, Routes, Tower } from '../shared/index.ts'
import './board.css'
import {routes} from '../simulation/index.ts'

const COLS = 7
const ROWS = 13
const RADIUS: Record<Kind, number> = { post: 0, beacon: 2.5, chime: 2.25, eddy: 2.5 }
const COLORS = { mint: '#7fffd4', coral: '#ff765f', ink: '#082a3a', pale: '#d8fff2' }
type Point = { x: number; y: number }

function cellCenter(cell: number): Point { return { x: cell % COLS + .5, y: Math.floor(cell / COLS) + .5 } }
function linePath(ctx: CanvasRenderingContext2D, path: number[], offset = .5) {
  if (!path.length) return
  const first = cellCenter(path[0]); ctx.beginPath(); ctx.moveTo(first.x, first.y)
  for (let i = 1; i < path.length; i++) { const p = cellCenter(path[i]); ctx.lineTo(p.x, p.y) }
  ctx.lineWidth = offset; ctx.lineJoin = 'round'; ctx.lineCap = 'round'
}
function drawTower(ctx: CanvasRenderingContext2D, tower: Tower, x: number, y: number, selected: boolean, mini: boolean) {
  ctx.save(); ctx.translate(x + .5, y + .53)
  const s = mini ? .78 : 1
  ctx.scale(s, s)
  ctx.shadowColor = tower.kind === 'eddy' ? '#65eacb' : '#071d2b'; ctx.shadowBlur = .18; ctx.shadowOffsetY = .1
  // Stone foundation and brass lower ring
  ctx.fillStyle = '#193d4a'; ctx.beginPath(); ctx.ellipse(0, .23, .34, .18, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#45a99c'; ctx.beginPath(); ctx.ellipse(0, .17, .31, .15, 0, 0, Math.PI * 2); ctx.fill()
  if (tower.kind === 'post') {
    ctx.fillStyle = '#c5a878'; ctx.beginPath(); ctx.roundRect(-.13, -.3, .26, .48, .04); ctx.fill()
    ctx.fillStyle = '#e1c693'; ctx.beginPath(); ctx.moveTo(-.2, -.3); ctx.lineTo(0, -.48); ctx.lineTo(.2, -.3); ctx.closePath(); ctx.fill()
  } else if (tower.kind === 'beacon') {
    ctx.fillStyle = '#c9d8c8'; ctx.beginPath(); ctx.moveTo(-.18, .13); ctx.lineTo(-.13, -.29); ctx.lineTo(.13, -.29); ctx.lineTo(.18, .13); ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#9bb7aa'; ctx.fillRect(-.14, -.13, .28, .07); ctx.fillRect(-.16, .01, .32, .06)
    ctx.fillStyle = '#f5d895'; ctx.fillRect(-.17, -.35, .34, .09)
    ctx.fillStyle = '#ffedb3'; ctx.beginPath(); ctx.arc(0, -.39, .1, 0, Math.PI * 2); ctx.fill()
    ctx.shadowColor = '#80ffe0'; ctx.shadowBlur = .36; ctx.strokeStyle = '#a6ffe9'; ctx.lineWidth = .035; ctx.beginPath(); ctx.arc(0, -.39, .16, 0, Math.PI * 2); ctx.stroke()
    ctx.shadowBlur = 0; ctx.fillStyle = '#ddf7e9'; ctx.beginPath(); ctx.moveTo(-.02, -.39); ctx.lineTo(-.46, -.52); ctx.lineTo(-.02, -.48); ctx.closePath(); ctx.fill()
  } else if (tower.kind === 'chime') {
    ctx.fillStyle = '#91aeb0'; ctx.beginPath(); ctx.moveTo(-.19, .14); ctx.lineTo(-.16, -.27); ctx.lineTo(.16, -.27); ctx.lineTo(.19, .14); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = '#e5d5a4'; ctx.lineWidth = .045
    for (const dx of [-.13, 0, .13]) { ctx.beginPath(); ctx.moveTo(dx, -.28); ctx.lineTo(dx, -.43); ctx.stroke(); ctx.fillStyle = '#f6d68f'; ctx.beginPath(); ctx.arc(dx, -.45, .055, 0, Math.PI * 2); ctx.fill() }
    ctx.fillStyle = '#f1d69b'; ctx.fillRect(-.22, -.31, .44, .07)
  } else {
    ctx.fillStyle = '#1b6470'; ctx.beginPath(); ctx.ellipse(0, -.06, .23, .28, 0, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#72f1d3'; ctx.lineWidth = .055
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(0, -.06, .13 + i * .07, .19 + i * .08, 0, .1, 2.7); ctx.stroke() }
    ctx.fillStyle = '#b7fff0'; ctx.beginPath(); ctx.arc(0, -.08, .07, 0, Math.PI * 2); ctx.fill()
  }
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0
  if (tower.tier === 2) { ctx.strokeStyle = '#ffe8a5'; ctx.lineWidth = .035; ctx.beginPath(); ctx.arc(0, -.08, .31, 0, Math.PI * 2); ctx.stroke() }
  if (selected) { ctx.strokeStyle = COLORS.mint; ctx.lineWidth = .045; ctx.setLineDash([.09, .055]); ctx.beginPath(); ctx.arc(0, -.06, .42, 0, Math.PI * 2); ctx.stroke() }
  ctx.restore()
}
function drawBoat(ctx: CanvasRenderingContext2D, hull: string, x: number, y: number, hit: boolean, time: number, mini: boolean, angle: number) {
  const scale = mini ? .58 : 1
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle+Math.sin(time / 480 + x) * .035); ctx.scale(scale, scale)
  ctx.shadowColor = hit ? '#fff1b6' : '#ff604f'; ctx.shadowBlur = hit ? .3 : .12
  ctx.fillStyle = hull === 'barge' ? '#b54f4c' : hull === 'glider' ? '#ff8b5e' : '#f16a57'
  ctx.beginPath(); ctx.moveTo(-.34, -.15); ctx.lineTo(.25, -.15); ctx.lineTo(.4, 0); ctx.lineTo(.25, .15); ctx.lineTo(-.34, .15); ctx.lineTo(-.25, 0); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#ffc18b'; ctx.beginPath(); ctx.moveTo(-.12, -.09); ctx.lineTo(.17, -.09); ctx.lineTo(.27, 0); ctx.lineTo(-.12, .09); ctx.closePath(); ctx.fill()
  ctx.fillStyle = '#fff4df'; ctx.beginPath(); ctx.arc(.04, 0, .035, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

export function Board({ towers, paths, gate, lane, tick, selected, tool, onCell, mini = false, showPaths = true, paused = false }: BoardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef(0)
  const hoverRef = useRef<number | null>(null)
  const uid=useId()
  const [hover, setHover] = useState<number | null>(null)
  const [focus, setFocus] = useState(selected ?? 8)
  const [size, setSize] = useState({ width: 0, height: 0, dpr: 1 })
  const preview=useMemo(()=>{
    if(!tool||mini||hover===null||towers.some(t=>t.cell===hover))return null
    try{return routes([...towers,{kind:tool,cell:hover,tier:1}])}catch{return null}
  },[tool,mini,hover,towers])
  const activePath = (preview??paths)[gate]
  const activeCell = lane?.path ?? activePath
  const markHover = useCallback((cell: number | null) => { hoverRef.current = cell; setHover(cell) }, [])

  useEffect(() => { const canvas = canvasRef.current; if (!canvas) return
    const resize = () => { const r = canvas.getBoundingClientRect(); setSize({ width: r.width, height: r.height, dpr: Math.min(window.devicePixelRatio || 1, 2) }) }
    const observer = new ResizeObserver(resize); observer.observe(canvas); resize(); return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas || !size.width || !size.height) return
    const ctx = canvas.getContext('2d'); if (!ctx) return
    if(canvas.width!==Math.round(size.width*size.dpr))canvas.width=Math.round(size.width*size.dpr); if(canvas.height!==Math.round(size.height*size.dpr))canvas.height=Math.round(size.height*size.dpr)
    const cw = size.width / COLS, ch = size.height / ROWS

    const render = (timestamp: number) => {
      ctx.setTransform(size.dpr * cw, 0, 0, size.dpr * ch, 0, 0)
      // Deep blue water with a gentle vertical current and animated reflected ribbons.
      const ocean = ctx.createLinearGradient(0, 0, COLS, ROWS); ocean.addColorStop(0, '#103c50'); ocean.addColorStop(.46, '#0d3448'); ocean.addColorStop(1, '#09283d')
      ctx.fillStyle = ocean; ctx.fillRect(0, 0, COLS, ROWS)
      for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
        const x = col, y = row
        ctx.fillStyle = (row + col) % 2 ? 'rgba(66,156,161,.055)' : 'rgba(4,26,42,.1)'; ctx.fillRect(x, y, 1, 1)
        ctx.strokeStyle = 'rgba(116,217,210,.15)'; ctx.lineWidth = .012; ctx.strokeRect(x + .035, y + .035, .93, .93)
        const phase = timestamp / 1700 + row * .58 + col * .28
        ctx.strokeStyle = 'rgba(145,227,218,.095)'; ctx.lineWidth = .018; ctx.beginPath(); ctx.moveTo(x + .12, y + .27 + Math.sin(phase) * .035); ctx.bezierCurveTo(x + .4, y + .21 + Math.cos(phase) * .04, x + .64, y + .33 + Math.sin(phase + 1) * .04, x + .9, y + .25 + Math.cos(phase + 2) * .04); ctx.stroke()
      }
      // Out-of-play piers at the entrance rows and outlet, integrated into the tile grid.
      for (const c of [1, 5]) { const p = cellCenter(c); ctx.fillStyle = 'rgba(8,23,34,.45)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, .39, .34, 0, 0, Math.PI * 2); ctx.fill() }
      const drawPath = (path: number[], active: boolean, faint = false) => {
        if (path.length < 2) return
        linePath(ctx, path, active ? .18 : .105)
        ctx.strokeStyle = active ? 'rgba(60,239,190,.22)' : faint ? 'rgba(157,203,208,.11)' : 'rgba(178,226,220,.2)'; ctx.setLineDash([]); ctx.stroke()
        linePath(ctx, path, active ? .043 : .026); ctx.strokeStyle = active ? '#9affdf' : 'rgba(184,223,222,.4)'; ctx.setLineDash(active ? [.15, .12] : [.045, .11]); ctx.lineDashOffset = active ? -timestamp / 260 : 0; ctx.stroke(); ctx.setLineDash([])
        if (active && !mini) for (let i = 2; i < path.length - 1; i += 4) {
          const p = cellCenter(path[i]), prev = cellCenter(path[i - 1]), next = cellCenter(path[i + 1]), dx = next.x - prev.x, dy = next.y - prev.y, len = Math.hypot(dx, dy) || 1
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(dy, dx)); ctx.fillStyle = 'rgba(205,255,238,.72)'; ctx.beginPath(); ctx.moveTo(.11, 0); ctx.lineTo(-.035, -.07); ctx.lineTo(-.005, 0); ctx.lineTo(-.035, .07); ctx.closePath(); ctx.fill(); ctx.restore()
        }
      }
      if (showPaths) { drawPath((preview??paths)[gate === 0 ? 1 : 0], false, true); drawPath(activeCell, true) }
      // Entrance buoys and the shared outlet beacon.
      for (const [cell, active, label] of [[1, gate === 0, 'W'], [5, gate === 1, 'E']] as const) {
        const p = cellCenter(cell); ctx.fillStyle = active ? '#9affdf' : '#c2a66f'; ctx.shadowColor = active ? '#6fffd2' : '#e5c988'; ctx.shadowBlur = active ? .26 : .08
        ctx.beginPath(); ctx.arc(p.x, p.y, .29, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
        ctx.fillStyle = '#092638'; ctx.font = 'bold .32px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, p.x, p.y)
      }
      const ex = cellCenter(87); ctx.fillStyle = 'rgba(255,197,116,.22)'; ctx.beginPath(); ctx.arc(ex.x, ex.y, .31, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffd28a'; ctx.beginPath(); ctx.arc(ex.x, ex.y, .11, 0, Math.PI * 2); ctx.fill()
      // Tower attack radius and the ghost placement preview.
      if (selected !== undefined && !mini) {
        const t = towers.find(item => item.cell === selected); if (t && RADIUS[t.kind]) {
          const p = cellCenter(t.cell); ctx.fillStyle = 'rgba(101,239,207,.055)'; ctx.strokeStyle = 'rgba(142,255,224,.36)'; ctx.lineWidth = .025; ctx.setLineDash([.08, .07]); ctx.beginPath(); ctx.arc(p.x, p.y, RADIUS[t.kind], 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([])
        }
      }
      const currentHover = hoverRef.current
      if (currentHover !== null && !mini) {
        const x = currentHover % COLS, y = Math.floor(currentHover / COLS), valid = !tool || (y > 0 && y < 12 && !!preview)
        ctx.fillStyle = valid ? 'rgba(111,255,211,.13)' : 'rgba(255,106,94,.16)'; ctx.fillRect(x + .06, y + .06, .88, .88)
        ctx.strokeStyle = valid ? '#91ffdb' : '#ff806f'; ctx.lineWidth = .04; ctx.setLineDash([.12, .07]); ctx.strokeRect(x + .08, y + .08, .84, .84); ctx.setLineDash([])
        if (tool && valid) drawTower(ctx, { cell: currentHover, kind: tool, tier: 1 }, x, y, false, false)
      }
      for (const tower of towers) drawTower(ctx, tower, tower.cell % COLS, Math.floor(tower.cell / COLS), selected === tower.cell, mini)
      if (lane) {
        for (const shot of lane.shots) {
          if(tick-shot.tick>4)continue
          const p = cellCenter(shot.cell), target = lane.path[Math.min(lane.path.length - 1, Math.floor(shot.z / 1000))] ?? shot.cell, q = cellCenter(target)
          ctx.strokeStyle = shot.kind === 'chime' ? 'rgba(255,232,168,.85)' : 'rgba(127,255,220,.85)'; ctx.lineWidth = .04; ctx.beginPath(); ctx.moveTo(p.x, p.y - .28); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.fillStyle = '#fff1b6'; ctx.beginPath(); ctx.arc(q.x, q.y, .12 + Math.sin(timestamp / 55) * .025, 0, Math.PI * 2); ctx.fill()
        }
        for (const boat of lane.boats) {
          const pz = boat.z / 1000, index = Math.min(activeCell.length - 2, Math.floor(pz)), a = cellCenter(activeCell[index] ?? activeCell[0] ?? 0), b = cellCenter(activeCell[index + 1] ?? activeCell[index] ?? 0), f = Math.max(0, Math.min(1, pz - index)); const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f
          const hit = boat.slowUntil > tick; drawBoat(ctx, boat.hull, x, y, hit, timestamp, mini, Math.atan2(b.y-a.y,b.x-a.x))
          if (!mini && boat.maxHp > 0) { ctx.fillStyle = 'rgba(5,20,30,.8)'; ctx.fillRect(x - .25, y - .3, .5, .055); ctx.fillStyle = '#ff9483'; ctx.fillRect(x - .25, y - .3, .5 * Math.max(0, boat.hp / boat.maxHp), .055) }
        }
      }
      // Quiet, gliding highlights outside the route add a sense of depth.
      if (!mini) for (let i = 0; i < 5; i++) {
        const x = (i * 1.83 + .4 + timestamp / 7600) % COLS, y = (i * 2.61 + .7 + Math.sin(timestamp / 1500 + i) * .08) % ROWS
        ctx.fillStyle = `rgba(191,255,239,${.12 + .07 * Math.sin(timestamp / 440 + i)})`; ctx.beginPath(); ctx.ellipse(x, y, .07, .018, -.12, 0, Math.PI * 2); ctx.fill()
      }
      if (!paused) frameRef.current = requestAnimationFrame(render)
    }
    render(performance.now())
    return () => cancelAnimationFrame(frameRef.current)
  }, [towers, paths, gate, lane, tick, selected, tool, showPaths, mini, paused, size, hover, preview])

  const getCell = (event: React.PointerEvent<HTMLCanvasElement>) => { const r = event.currentTarget.getBoundingClientRect(); const x = Math.floor((event.clientX - r.left) / r.width * COLS); const y = Math.floor((event.clientY - r.top) / r.height * ROWS); return x >= 0 && x < COLS && y >= 0 && y < ROWS ? y * COLS + x : null }
  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => markHover(getCell(event))
  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => { if (mini) return; const cell = getCell(event); if (cell === null) return; setFocus(cell); onCell?.(cell) }
  const onKeyDown = (event: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (mini) return
    let next = focus
    if (event.key === 'ArrowUp') next = Math.max(0, focus - COLS)
    else if (event.key === 'ArrowDown') next = Math.min(COLS * ROWS - 1, focus + COLS)
    else if (event.key === 'ArrowLeft') next = focus % COLS ? focus - 1 : focus
    else if (event.key === 'ArrowRight') next = focus % COLS < COLS - 1 ? focus + 1 : focus
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onCell?.(focus); markHover(focus); return }
    else if (event.key === 'Escape') { markHover(null); return }
    else return
    event.preventDefault(); setFocus(next); markHover(next)
  }
  const focused = focus % COLS, focusedRow = Math.floor(focus / COLS)
  return <div className={`tg-board${mini ? ' tg-board-mini' : ''}`} style={{ aspectRatio: '7 / 13' }}>
    <canvas ref={canvasRef} className="tg-sea-canvas" role="grid" aria-label={mini ? 'Miniature tidal canal board' : 'Tidal canal board, 7 columns by 13 rows'} tabIndex={mini ? -1 : 0} onPointerMove={onPointerMove} onPointerLeave={() => markHover(null)} onPointerDown={onPointerDown} onKeyDown={onKeyDown} aria-rowcount={ROWS} aria-colcount={COLS} aria-activedescendant={`tidegrid-cell-${uid}-${focus}`} />
    <div className="tg-sr-only" id={`tidegrid-cell-${uid}-${focus}`} role="gridcell" aria-label={`Row ${focusedRow + 1}, column ${focused + 1}`} />
  </div>
}
