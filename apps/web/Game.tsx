import { Captain, Coin, TowerGlyph, BoatGlyph } from './HarborArt.tsx'
import { boardSize, TICKS } from '../../packages/shared/index.ts'
import { routes, extraSkiffs } from '../../packages/simulation/index.ts'
import { useEffect, useState } from 'react'
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  BadgeHelp,
  Bot,
  Check,
  ChevronDown,
  CircleHelp,
  Coins,
  Copy,
  Crown,
  Crosshair,
  FastForward,
  FlaskConical,
  Gauge,
  Heart,
  Info,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Shield,
  Swords,
  Timer,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react'
import type { Gate, Group, Kind, Routes, Seat } from '../../packages/shared/index.ts'
import { Board } from '../../packages/renderer/Board.tsx'
import { standalone } from './controller.ts'
import './game.css'

type GameProps = import('../../packages/shared/index.ts').GameProps

const towerInfo: Record<Kind, { name: string; cost: number; upgrade: number; tint: string; desc: string }> = {
  post: { name: 'Post', cost: 6, upgrade: 0, tint: 'mint', desc: 'Bends the route for less.' },
  beacon: { name: 'Beacon', cost: 24, upgrade: 28, tint: 'gold', desc: 'Hits the lead boat for 12.' },
  chime: { name: 'Chime', cost: 36, upgrade: 40, tint: 'coral', desc: 'Deals 18 splash damage.' },
  eddy: { name: 'Eddy', cost: 30, upgrade: 32, tint: 'blue', desc: 'Slows a boat by 20%.' },
}
const groupInfo: Record<
  Group,
  { name: string; cost: number; bonus: number; hull: string; count: string; desc: string }
> = {
  shoal: { name: 'Shoal', cost: 10, bonus: 2, hull: 'Skiff', count: '2 boats', desc: 'Two steady skiffs.' },
  sprint: { name: 'Sprint', cost: 17, bonus: 2, hull: 'Glider', count: '2 boats', desc: 'Two fast gliders.' },
  freight: {
    name: 'Freight',
    cost: 27,
    bonus: 1,
    hull: 'Barge',
    count: '1 boat',
    desc: 'Costs 3 integrity on exit.',
  },
}
const kinds: Kind[] = ['beacon', 'chime', 'eddy', 'post']
const groups: Group[] = ['shoal', 'sprint', 'freight']
const pct = (n: number, d: number) => (d ? Math.max(0, Math.min(100, (n / d) * 100)) : 0)
const credits = (n: number) => `${Math.floor(n).toString().padStart(2, '0')}`
const cellXY = (cell: number, cols: number) => `R${Math.floor(cell / cols) + 1} · C${(cell % cols) + 1}`

function Tag({ children, tone = '' }: { children: React.ReactNode; tone?: string }) {
  return <span className={`tg-tag ${tone}`}>{children}</span>
}
function Meter({ value, max, tone = 'mint' }: { value: number; max: number; tone?: string }) {
  return (
    <div className="tg-meter">
      <i className={tone} style={{ width: `${pct(value, max)}%` }} />
    </div>
  )
}

export function Game(p: GameProps) {
  const [tool, setTool] = useState<Kind | null>(null),
    [selected, setSelected] = useState<number | null>(null)
  const [size, setSize] = useState<'wide' | 'compact'>('wide')
  const [previewSteps, setPreviewSteps] = useState<number | null>(null)
  const [layout, setLayout] = useState<'maze' | 'empty' | 'C'>('maze')
  const [modal, setModal] = useState<'create' | 'join' | 'lab' | 'help' | 'settings' | 'welcome' | null>(null)
  const [name, setName] = useState(() => 'Captain ' + Math.floor(100 + Math.random() * 900)),
    [roomCode, setRoomCode] = useState(p.linkInvite || ''),
    [roomSize, setRoomSize] = useState(2),
    [labLayout, setLabLayout] = useState<'A' | 'B' | 'C' | 'empty'>('C'),
    [labGate, setLabGate] = useState<Gate>(0)
  const [sound, setSound] = useState(true),
    [showRival, setShowRival] = useState(false),
    [copied, setCopied] = useState(false),
    [mobileTab, setMobileTab] = useState<'build' | 'board' | 'send'>('board')
  const me = p.state.seats[p.me] ?? p.state.seats[0]
  const { cols, rows, straight } = boardSize(me.arena)
  const waveTicks = p.state.waveTicks ?? TICKS
  const targetIdx = p.state.targets[p.me]
  const rivalIdx = targetIdx >= 0 ? targetIdx : p.state.seats.findIndex((s, i) => i !== p.me && s.hp > 0)
  const rival = rivalIdx >= 0 ? p.state.seats[rivalIdx] : undefined
  const myLane = p.state.lanes[p.me]
  const paths: Routes =
    p.state.phase === 'combat' && !p.future
      ? routes(me.towers, me.arena)
      : p.quote.ok
        ? p.quote.paths
        : routes(me.towers, me.arena)
  const incoming = p.state.seats[p.state.targets.indexOf(p.me)]
  const online = p.mode === 'online'
  const combat = p.state.phase === 'combat'
  const planning = p.state.phase === 'plan'
  const waiting = p.state.phase === 'lobby'
  const showNext = combat && p.mode !== 'lab' && p.state.round < 16 && me.hp > 0
  const [voted, setVoted] = useState(false)
  useEffect(() => {
    if (p.state.phase !== 'finished') setVoted(false)
  }, [p.state.phase])
  useEffect(() => {
    setTool(null)
    setSelected(null)
    setShowRival(false)
    setMobileTab('board')
  }, [p.mode, p.state.phase, p.state.round, p.future, me.arena])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowRival(false)
        setModal(null)
        setTool(null)
        setSelected(null)
        setMobileTab('board')
        return
      }
      if (modal || e.ctrlKey || e.metaKey || e.altKey) return
      if ((planning || p.future) && /^[1-4]$/.test(e.key)) {
        setTool(kinds[Number(e.key) - 1])
        setSelected(null)
        setMobileTab('board')
      }
      if (!online && e.key.toLowerCase() === 'p') p.togglePause()
      if (e.key.toLowerCase() === 'z' && p.canUndo) p.undo()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [modal, planning, p.future, online, p.canUndo, p.togglePause, p.undo])

  const shownGate: Gate = p.future && p.state.phase === 'combat' ? (p.state.gate === 0 ? 1 : 0) : p.state.gate
  const steps = (tool ? previewSteps : null) ?? paths[shownGate].length - 1
  const pressure = extraSkiffs(me.arena, steps, p.state.round + Number(p.future))
  const live = p.state.phase === 'combat' && !p.future
  const available = live ? me.bank : p.quote.ok ? p.quote.remaining : me.bank
  const towerAt = (cell: number) => p.draft.towers.find((t) => t.cell === cell)
  const selectedTower = selected === null ? undefined : towerAt(selected)
  const maxHP = 12
  const waveProgress =
    p.state.phase === 'combat' ? pct(p.state.tick, waveTicks) : p.state.phase === 'plan' ? 100 : 0
  const emitSound = (on: boolean) => {
    setSound(on)
    window.dispatchEvent(new CustomEvent('tidegrid:sound', { detail: on }))
  }
  useEffect(() => {
    if (p.linkInvite) {
      setRoomCode(p.linkInvite)
      setModal('join')
    }
  }, [p.linkInvite])
  const doCell = (cell: number) => {
    if (!canEdit) return
    if (towerAt(cell)) {
      setTool(null)
      setSelected(cell)
      if (matchMedia('(max-width:959px)').matches) setMobileTab('build')
      return
    }
    if (tool) {
      p.edit({ ...p.draft, towers: [...p.draft.towers, { cell, kind: tool, tier: 1 }] })
      setSelected(cell)
      return
    }
    setSelected(selected === cell ? null : cell)
  }
  const placeStroke = (cells: number[]) => {
    if (!canEdit || !tool) return
    const additions = cells
      .filter((cell) => !towerAt(cell))
      .map((cell) => ({ cell, kind: tool, tier: 1 as const }))
    if (additions.length) p.edit({ ...p.draft, towers: [...p.draft.towers, ...additions] })
    setSelected(null)
  }
  const upgrade = () => {
    if (!selectedTower || selected === null) return
    const t = selectedTower
    if (t.tier === 2) return
    p.edit({ ...p.draft, towers: p.draft.towers.map((x) => (x.cell === selected ? { ...x, tier: 2 } : x)) })
    setTool(null)
  }
  const remove = () => {
    if (selected === null) return
    p.edit({ ...p.draft, towers: p.draft.towers.filter((t) => t.cell !== selected) })
    setSelected(null)
    setTool(null)
  }
  const addGroup = (g: Group) => {
    if (p.draft.groups.length >= 4) return
    p.edit({ ...p.draft, groups: [...p.draft.groups, g] })
  }
  const removeGroup = (i: number) => p.edit({ ...p.draft, groups: p.draft.groups.filter((_, n) => n !== i) })
  const submitCreate = () => {
    if (name.trim()) p.create(name.trim(), roomSize)
    setModal(null)
  }
  const submitJoin = () => {
    if (name.trim() && roomCode.trim()) p.join(name.trim(), roomCode.trim())
    setModal(null)
  }
  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(p.invite || window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
      window.prompt('Copy this invite', p.invite)
    }
  }
  const started = () => {
    if (combat) {
      if (online && showNext) p.setFuture(!p.future)
      else if (!online) p.togglePause()
    } else p.start()
    setMobileTab('board')
  }
  const returnHome = () => {
    p.leave()
    setModal(null)
  }
  const playerName = (seat: Seat | undefined) => seat?.name || 'Waiting for rival'
  const canEdit = (planning || p.future) && me.hp > 0
  return (
    <main
      className={`tg-shell ${mobileTab === 'build' ? 'mobile-build' : mobileTab === 'send' ? 'mobile-send' : ''}`}
    >
      <header className="tg-topbar">
        <button className="tg-brand" onClick={() => setModal('welcome')} aria-label="Tidegrid home">
          <span className="tg-brand-mark">
            <Anchor size={24} />
          </span>
          <span>
            TIDE<b>GRID</b>
          </span>
        </button>
        <div className="tg-matchline">
          <span>
            Round {Math.max(1, p.state.round)}
            {p.mode !== 'lab' && <small> / 16</small>}
          </span>
        </div>
        <div className="tg-top-actions">
          {!online && (
            <button className="tg-plain-button play-menu" onClick={() => setModal('welcome')}>
              <Swords size={14} /> PLAY MODES
            </button>
          )}
          {p.mode === 'online' && (
            <button className="tg-invite-btn" onClick={copyInvite}>
              <Copy size={14} />
              {copied ? 'COPIED' : 'INVITE'}
            </button>
          )}
          <button
            className="tg-icon-btn tg-sound"
            aria-label={sound ? 'Mute sounds' : 'Enable sounds'}
            onClick={() => emitSound(!sound)}
          >
            {sound ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
          <button className="tg-icon-btn" aria-label="Help" onClick={() => setModal('help')}>
            <CircleHelp size={17} />
          </button>
          <button className="tg-icon-btn" aria-label="Settings" onClick={() => setModal('settings')}>
            <Settings2 size={17} />
          </button>
        </div>
      </header>
      {mobileTab !== 'board' && (
        <button
          aria-label="Return to canal"
          className="tg-sheet-shade"
          onClick={() => setMobileTab('board')}
        />
      )}
      <div className="tg-main-layout">
        <div className="tg-side own">
          <div className="tg-player-chip">
            <div className="tg-avatar">
              <Captain />
            </div>
            <strong>{playerName(me)}</strong>
            <span className="tg-health">
              <Heart fill="#ff5269" />
              {me.hp}
            </span>
            <Meter value={me.hp} max={maxHP} tone="mint" />
          </div>
          <aside className={`tg-panel tg-build-panel ${mobileTab === 'build' ? 'mobile-visible' : ''}`}>
            <div className="tg-panel-head">
              <h2>Build towers</h2>
              <span
                className="wallet"
                aria-label={`${credits(available)} credits available`}
                title="Available credits"
              >
                <Coin />
                {credits(available)}
              </span>
              <button
                aria-label="Close panel"
                className="tg-panel-close"
                onClick={() => setMobileTab('board')}
              >
                <X size={15} />
              </button>
            </div>
            <div className="tg-tool-grid">
              {kinds.map((k) => {
                let item = towerInfo[k]
                let cost = item.cost
                let selectedTool = tool === k
                return (
                  <button
                    key={k}
                    className={`tg-tool-card ${item.tint} ${selectedTool ? 'selected' : ''}`}
                    onClick={() => {
                      if (canEdit) {
                        setTool(selectedTool ? null : k)
                        setSelected(null)
                        setMobileTab('board')
                      }
                    }}
                    disabled={!canEdit}
                    aria-pressed={selectedTool}
                    title={item.desc}
                  >
                    <span className="tg-tool-art">
                      <TowerGlyph kind={k} size={76} />
                    </span>
                    <span className="tg-tool-title">{item.name}</span>
                    <span className="tg-tool-cost">
                      <Coin />
                      {cost}
                    </span>
                    <span className="tg-sr-only">{item.desc}</span>
                    {selectedTool && (
                      <span className="tg-selected-dot">
                        <Check size={11} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            {selectedTower && (
              <div className="tg-inspector">
                <div className="tg-inspector-icon">
                  <TowerGlyph kind={selectedTower.kind} size={29} />
                </div>
                <div className="tg-inspector-info">
                  <b>
                    {towerInfo[selectedTower.kind].name} <small>{cellXY(selected!, cols)}</small>
                  </b>
                  <span>
                    Tier {selectedTower.tier} ·{' '}
                    {selectedTower.tier === 2 || selectedTower.kind === 'post'
                      ? 'MAX LEVEL'
                      : 'UPGRADE AVAILABLE'}
                  </span>
                </div>
                {selectedTower.kind !== 'post' && selectedTower.tier === 1 && (
                  <button
                    className="tg-inspector-action"
                    title="Upgrade tower"
                    onClick={upgrade}
                    disabled={!canEdit}
                  >
                    <ArrowUpRightIcon />
                    {towerInfo[selectedTower.kind].upgrade} CR
                  </button>
                )}
                <button className="tg-trash" onClick={remove} aria-label="Sell structure" disabled={!canEdit}>
                  <Trash2 size={14} />
                </button>
              </div>
            )}
            {live && rival && (
              <div className="tg-scout">
                <div>
                  <small>RIVAL CANAL</small>
                  <strong>{rival.name}</strong>
                  <span>{rival.hp} integrity</span>
                  <span>{p.state.lanes[rivalIdx]?.kills ?? 0} stopped</span>
                  <span>{p.state.lanes[rivalIdx]?.leaks ?? 0} escaped</span>
                </div>
                <Board
                  arena={rival.arena}
                  towers={rival.towers}
                  paths={routes(rival.towers, rival.arena)}
                  lane={p.state.lanes[rivalIdx]}
                  tick={p.state.tick}
                  gate={p.state.gate}
                  mini
                  paused={p.paused}
                />
              </div>
            )}
            <div className="tg-build-footer">
              <div className="tg-build-hint">
                <Crosshair size={14} />
                <span>
                  {tool ? (
                    <>{towerInfo[tool].desc}</>
                  ) : live ? (
                    'Watch the boats cross your canal.'
                  ) : (
                    'Pick a tower, then tap or drag to build.'
                  )}
                </span>
              </div>
              <button
                className={`tg-undo ${!p.canUndo ? 'disabled' : ''}`}
                onClick={p.undo}
                disabled={!p.canUndo || !canEdit}
              >
                <Undo2 size={14} />
                <span>UNDO</span>
              </button>
            </div>
            {p.state.seats.length > 2 && (
              <div className="tg-roster">
                {p.state.seats.map((s, i) => (
                  <span key={i}>
                    <b>{s.name}</b>
                    <i>{s.hp}♥</i>
                  </span>
                ))}
              </div>
            )}
          </aside>
        </div>
        <section className={`tg-center ${combat || p.mode === 'lab' ? 'expanded' : ''}`}>
          <div className="tg-board-heading">
            {!live && (
              <div aria-label={`${credits(available)} credits available`} className="tg-mobile-credit">
                <Coin />
                {credits(available)}
              </div>
            )}
            {tool && (
              <div className="tg-tool-toast">
                <TowerGlyph kind={tool} size={20} />
                <span>
                  <b>{towerInfo[tool].name}</b> · Tap or drag
                </span>
                <button onClick={() => setTool(null)} aria-label="Cancel placement">
                  <X size={14} />
                </button>
              </div>
            )}
            <div className="tg-board-title">
              <span className="tg-board-kicker">{shownGate === 0 ? 'West' : 'East'} gate</span>
              <h1>
                {live
                  ? 'Wave in progress'
                  : p.future
                    ? 'Plan round ' + (p.state.round + 1)
                    : waiting
                      ? 'Waiting for players'
                      : me.hp === 0
                        ? 'Spectating'
                        : 'Plan your defense'}
              </h1>
              {live && (
                <p>
                  {myLane?.kills ?? 0} stopped · {myLane?.leaks ?? 0} escaped
                </p>
              )}
            </div>
            <div className="tg-board-actions">
              {(combat || (planning && !p.paused)) && (
                <span className="tg-clock">
                  <Timer size={16} />
                  {Math.ceil(((combat ? waveTicks : 160) - p.state.tick) / 20)}s
                </span>
              )}
              {p.mode === 'lab' && !combat && (
                <button className="tg-plain-button" onClick={() => setModal('lab')}>
                  <FlaskConical size={14} /> SCENARIO
                </button>
              )}
              {!online && (
                <button
                  className="tg-plain-button"
                  aria-label="Change speed"
                  onClick={() => p.setSpeed(p.speed === 4 ? 1 : p.speed * 2)}
                >
                  <FastForward size={13} />
                  {p.speed}×
                </button>
              )}
              {!online && combat && (
                <button
                  className="tg-icon-btn"
                  aria-label={p.paused ? 'Resume' : 'Pause'}
                  onClick={p.togglePause}
                >
                  {p.paused ? <Play size={14} /> : <Pause size={14} />}
                </button>
              )}
              {p.mode === 'lab' && (
                <button className="tg-plain-button" onClick={p.step}>
                  STEP
                </button>
              )}
              {showNext && (
                <button
                  className={`tg-plain-button ${p.future ? 'active' : ''}`}
                  onClick={() => p.setFuture(!p.future)}
                >
                  <ArrowRight size={14} />
                  {p.future ? 'LIVE CHANNEL' : 'NEXT ROUND'}
                </button>
              )}
            </div>
          </div>
          {live && (
            <div
              className="tg-wave-progress"
              role="progressbar"
              aria-label="Wave progress"
              aria-valuenow={Math.floor(waveProgress)}
            >
              <div className="tg-wave-progress-fill" style={{ width: `${waveProgress}%` }} />
              <span>
                WAVE {String(p.state.round).padStart(2, '0')}
                <b>{Math.floor(waveProgress)}%</b>
              </span>
            </div>
          )}
          <div className={`tg-canal-wrap ${live ? 'combat' : ''} ${p.future ? 'future' : ''}`}>
            <div className={'tg-board-frame' + (cols === 15 ? ' tg-wide' : '')}>
              <div className="tg-board-canvas">
                <Board
                  towers={live && !p.future ? (me?.towers ?? []) : p.draft.towers}
                  paths={paths}
                  gate={shownGate}
                  lane={live ? myLane : undefined}
                  tick={p.state.tick}
                  selected={selected ?? undefined}
                  tool={canEdit ? (tool ?? undefined) : undefined}
                  key={me.arena ?? 'room'}
                  arena={me.arena}
                  onStroke={placeStroke}
                  onPreview={setPreviewSteps}
                  onCell={doCell}
                  showPaths
                  paused={p.paused}
                />
              </div>
              <div
                className="tg-trip"
                aria-live="polite"
                title="Skiff time without slows, compared to open water"
              >
                <span>{steps} tiles</span>
                <b>{steps / 2}s</b>
                <span>+{(steps - straight) / 2}s detour</span>
                {pressure > 0 && (
                  <span className="tg-pressure">
                    +{pressure} skiff{pressure > 1 ? 's' : ''}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>
        <div className="tg-side opponent">
          <button
            className="tg-opponent-chip"
            aria-label={`Scout ${playerName(rival)}, ${rival?.hp ?? 0} integrity`}
            title="Scout rival canal"
            aria-expanded={showRival}
            disabled={!rival}
            onClick={() => setShowRival(!showRival)}
          >
            <div className="tg-avatar">
              <Captain rival />
            </div>
            <strong>
              {playerName(rival)} <ChevronDown size={15} />
            </strong>
            <span className="tg-health">
              <Heart fill="#ff5269" />
              {rival?.hp ?? '–'}
            </span>
            <Meter value={rival?.hp ?? 0} max={maxHP} tone="coral" />
          </button>
          <aside className={`tg-panel tg-send-panel ${mobileTab === 'send' ? 'mobile-visible' : ''}`}>
            <div className="tg-panel-head">
              <h2>Send fleet</h2>
              {p.state.round + Number(p.future) < 16 && (
                <div className="tg-income-card" title="Next payout including fleet bonuses">
                  Next <Coin />
                  {28 + (p.quote.ok ? p.quote.bonus : (me.bonus ?? 0))}
                </div>
              )}
              <button
                aria-label="Close panel"
                className="tg-panel-close"
                onClick={() => setMobileTab('board')}
              >
                <X size={15} />
              </button>
            </div>
            <div className="tg-send-list">
              {groups.map((g) => {
                const item = groupInfo[g]
                return (
                  <div className={`tg-send-option ${g}`} key={g} title={item.desc}>
                    <div className="tg-send-art">
                      <BoatGlyph hull={item.hull.toLowerCase()} size={64} />
                      <span>×{item.count[0]}</span>
                    </div>
                    <div className="tg-send-info">
                      <b>{item.name}</b>
                      <small className="tg-sr-only">{item.desc}</small>
                      <span>
                        <Coin />
                        {item.cost} <i>+{item.bonus} income</i>
                      </span>
                    </div>
                    <button
                      className="tg-add-send"
                      aria-label={`Send ${item.name}`}
                      onClick={() => canEdit && addGroup(g)}
                      disabled={!canEdit || p.draft.groups.length >= 4}
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                )
              })}
            </div>
            <div className="tg-queued-head">
              <span>Wave queue</span>
              <small>{p.draft.groups.length} / 4</small>
            </div>
            <div className="tg-queue-list">
              {p.draft.groups.map((g, i) => (
                <div className="tg-queue-item" key={`${g}-${i}`}>
                  <BoatGlyph hull={groupInfo[g].hull.toLowerCase()} size={36} />
                  <b className="tg-sr-only">{groupInfo[g].name}</b>
                  {i > 0 && (
                    <button
                      onClick={() => {
                        const groups = p.draft.groups.slice()
                        ;[groups[i - 1], groups[i]] = [groups[i], groups[i - 1]]
                        p.edit({ ...p.draft, groups })
                      }}
                      disabled={!canEdit}
                      aria-label="Move group earlier"
                    >
                      ←
                    </button>
                  )}
                  <button
                    onClick={() => removeGroup(i)}
                    disabled={!canEdit}
                    aria-label={`Remove ${groupInfo[g].name}`}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
              {Array.from({ length: Math.max(0, 4 - p.draft.groups.length) }, (_, i) => (
                <span key={i} className="tg-slot">
                  <Anchor size={19} />
                </span>
              ))}
            </div>
            <button
              className={`tg-start-wave ${p.state.phase === 'lobby' ? 'lobby' : ''}`}
              onClick={started}
              disabled={p.state.phase === 'finished' || (online && (planning || (combat && !showNext)))}
            >
              <span className="start-icon">
                {p.state.phase === 'combat' ? (
                  <Pause size={16} />
                ) : p.state.phase === 'finished' ? (
                  <Crown size={16} />
                ) : p.mode === 'online' && p.state.phase === 'lobby' ? (
                  <Check size={16} />
                ) : (
                  <Play size={16} fill="currentColor" />
                )}
              </span>
              <span>
                {combat
                  ? online
                    ? p.future
                      ? 'WATCH LIVE'
                      : 'PLAN NEXT ROUND'
                    : p.paused
                      ? 'RESUME WAVE'
                      : 'PAUSE WAVE'
                  : waiting
                    ? p.ready[p.me]
                      ? 'READY · CANCEL'
                      : 'READY UP'
                    : online
                      ? 'AUTO LOCK · ' + Math.ceil((160 - p.state.tick) / 20) + 's'
                      : 'START WAVE'}
              </span>
            </button>
          </aside>
        </div>
      </div>
      {online && p.status && <div className="tg-network">{p.status}</div>}
      {showRival && rival && (
        <section className="tg-rival-dock">
          <div className="tg-rival-head">
            <div className="tg-rival-identity">
              <span className="tg-rival-emblem">
                <Shield size={14} />
              </span>
              <div>
                <small>OPPOSING CHANNEL</small>
                <b>
                  {playerName(rival)}{' '}
                  {rival.bot && (
                    <Tag>
                      <Bot size={10} /> BOT
                    </Tag>
                  )}
                </b>
              </div>
            </div>
            <div className="tg-rival-hp">
              <Heart size={13} />
              <b>{rival.hp}</b>
              <i>/ 12</i>
              <Meter value={rival.hp} max={12} tone="coral" />
            </div>
            <div className="tg-rival-meta">
              <span>
                <Coins size={12} />
                {credits(rival.bank)} CR
              </span>
              <span>
                <Crosshair size={12} />
                {rival.towers.length} STRUCTURES
              </span>
            </div>
            <div className="tg-rival-board">
              <Board
                arena={rival.arena}
                towers={rival.towers}
                paths={routes(rival.towers, rival.arena)}
                gate={p.state.gate}
                lane={p.state.lanes[rivalIdx]}
                tick={p.state.tick}
                mini
                showPaths
                paused={p.paused}
              />
            </div>
            <div className="tg-rival-direction">
              <span>INCOMING FROM</span>
              <ArrowRight size={13} />
              <b>{playerName(incoming ?? rival)}</b>
            </div>
          </div>
          <button
            className="tg-rival-collapse"
            onClick={() => setShowRival(false)}
            aria-label="Hide rival channel"
          >
            <ChevronDown size={14} />
          </button>
        </section>
      )}

      <nav className="tg-mobile-nav" aria-label="Game panels">
        <button className={mobileTab === 'build' ? 'active' : ''} onClick={() => setMobileTab('build')}>
          <TowerGlyph kind="beacon" size={30} />
          BUILD
        </button>
        <button className={mobileTab === 'board' ? 'active' : ''} onClick={() => setMobileTab('board')}>
          <Crosshair size={19} />
          CANAL
        </button>
        <button className={mobileTab === 'send' ? 'active' : ''} onClick={() => setMobileTab('send')}>
          <BoatGlyph size={32} />
          SEND
        </button>
      </nav>
      {p.state.phase === 'finished' && (
        <div className="tg-finish-scrim">
          <div className="tg-finish-card">
            <span className="tg-finish-icon">
              <Crown size={24} />
            </span>
            <small>FINAL REPORT · ROUND {p.state.round}</small>
            <h2>
              {p.mode === 'lab'
                ? (myLane?.kills ?? 0) + ' of 6 stopped'
                : p.state.winners.length > 1
                  ? 'Shared finish'
                  : p.state.winners.includes(p.me)
                    ? 'Channel secured.'
                    : 'Your fleet is lost.'}
            </h2>
            <p>
              {p.mode === 'lab'
                ? myLane?.leaks + ' escaped · ' + myLane?.loss + ' integrity lost'
                : p.state.winners.length > 1
                  ? 'A hard-fought draw across the tides.'
                  : p.state.winners.includes(p.me)
                    ? `${rival ? playerName(rival) : 'The rival'} has been turned back.`
                    : 'The rival broke through your defenses.'}
            </p>
            <div className="tg-finish-stats">
              <span>
                <Heart size={14} />
                {me?.hp ?? 0} INTEGRITY
              </span>
              <span>
                <Crosshair size={14} />
                {me?.damage ?? 0} DAMAGE DEALT
              </span>
            </div>
            <button
              className="tg-start-wave"
              disabled={voted}
              onClick={() => {
                if (online) setVoted(true)
                p.rematch()
              }}
            >
              <RotateCcw size={15} />
              {online
                ? voted
                  ? 'WAITING FOR OTHERS'
                  : 'REQUEST REMATCH'
                : p.mode === 'lab'
                  ? 'RESET LAB'
                  : 'NEW MATCH'}
            </button>
            {!online && (
              <button className="tg-replay-btn" onClick={p.replay}>
                REPLAY WAVE
              </button>
            )}
            <button className="tg-replay-btn" onClick={returnHome}>
              BACK TO PRACTICE
            </button>
          </div>
        </div>
      )}
      {p.state.phase === 'lobby' && p.mode === 'online' && (
        <div className="tg-lobby-strip">
          <span className="lobby-pulse" />
          <b>ROOM {p.room}</b>
          <span>
            {p.state.seats.length} CAPTAINS · {p.ready.filter(Boolean).length} READY
          </span>
          {p.invite && (
            <button onClick={copyInvite}>
              <Copy size={12} />
              {copied ? 'COPIED' : 'COPY INVITE LINK'}
            </button>
          )}
          <button onClick={started} className="host-start">
            {p.ready[p.me] ? 'CANCEL READY' : 'READY UP'}
          </button>
        </div>
      )}
      {p.error && (
        <div className="tg-error-toast" role="alert">
          <Info size={15} />
          {p.error}
        </div>
      )}
      {modal && (
        <div className="tg-modal-backdrop" onClick={() => setModal(null)}>
          <section className="tg-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button className="tg-modal-x" onClick={() => setModal(null)} aria-label="Close">
              <X size={17} />
            </button>
            {modal === 'create' && (
              <>
                <div className="tg-modal-eyebrow">
                  <Anchor size={14} /> PRIVATE ARENA
                </div>
                <h2>Create a room</h2>
                <p>Set the roster, then share a secure invite with your crew.</p>
                <label>
                  CALLSIGN
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={18} autoFocus />
                </label>
                <div>
                  FLEET SIZE
                  <div className="tg-stepper">
                    <button aria-label="Fewer players" onClick={() => setRoomSize(Math.max(2, roomSize - 1))}>
                      <Minus size={14} />
                    </button>
                    <b>
                      {roomSize} <small>CAPTAINS</small>
                    </b>
                    <button aria-label="More players" onClick={() => setRoomSize(Math.min(7, roomSize + 1))}>
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
                <button className="tg-modal-primary" onClick={submitCreate}>
                  OPEN ARENA <ArrowRight size={15} />
                </button>
                <button className="tg-modal-secondary" onClick={() => setModal('join')}>
                  JOIN AN EXISTING ROOM
                </button>
              </>
            )}
            {modal === 'join' && (
              <>
                <div className="tg-modal-eyebrow">
                  <ArrowRight size={14} /> PRIVATE ARENA
                </div>
                <h2>Join your crew</h2>
                <p>Enter an invite code or paste the room link shared with you.</p>
                <label>
                  CALLSIGN
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={18} autoFocus />
                </label>
                <label>
                  INVITE CODE
                  <input
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    placeholder="8-character room code"
                  />
                </label>
                <button className="tg-modal-primary" onClick={submitJoin}>
                  JOIN ARENA <ArrowRight size={15} />
                </button>
                <button className="tg-modal-secondary" onClick={() => setModal('create')}>
                  CREATE A NEW ROOM
                </button>
              </>
            )}
            {modal === 'lab' && (
              <>
                <div className="tg-modal-eyebrow">
                  <FlaskConical size={14} /> CHANNEL LAB
                </div>
                <h2>Choose a scenario</h2>
                <p>Replay a fixed fleet against a known tower layout.</p>
                <div className="tg-lab-options">
                  {(['A', 'B', 'C', 'empty'] as const).map((x) => (
                    <button className={labLayout === x ? 'active' : ''} onClick={() => setLabLayout(x)}>
                      <span>{x === 'empty' ? '∞' : x}</span>
                      <b>{x === 'empty' ? 'Open water' : `Layout ${x}`}</b>
                      <small>
                        {x === 'A'
                          ? 'West-specialist · 2 towers'
                          : x === 'B'
                            ? 'Split coverage · 2 towers'
                            : x === 'C'
                              ? 'Balanced · 3 towers'
                              : 'No structures · 0 towers'}
                      </small>
                    </button>
                  ))}
                </div>
                <div>
                  ACTIVE GATE
                  <div className="tg-segment">
                    <button className={labGate === 0 ? 'active' : ''} onClick={() => setLabGate(0)}>
                      WEST GATE
                    </button>
                    <button className={labGate === 1 ? 'active' : ''} onClick={() => setLabGate(1)}>
                      EAST GATE
                    </button>
                  </div>
                </div>
                <button
                  className="tg-modal-primary"
                  onClick={() => {
                    p.lab(labLayout, labGate)
                    setModal(null)
                  }}
                >
                  LOAD SCENARIO <ArrowRight size={15} />
                </button>
              </>
            )}
            {modal === 'help' && (
              <>
                <div className="tg-modal-eyebrow">
                  <BadgeHelp size={14} /> FIELD MANUAL
                </div>
                <h2>Read the tide.</h2>
                <p>Every round, defend one approach while sending a wave down your rival’s channel.</p>
                <div className="tg-help-steps">
                  <div>
                    <i>01</i>
                    <span>
                      <b>Build a maze</b>
                      <small>
                        Drag to build a wall. Leave both gates a way out. Undo removes the entire stroke. The
                        time below the grid tracks a skiff without slows.
                      </small>
                    </span>
                  </div>
                  <div>
                    <i>02</i>
                    <span>
                      <b>Choose a fleet</b>
                      <small>Shoals build income. Gliders move fast. Barges hit harder on exit.</small>
                    </span>
                  </div>
                  <div>
                    <i>03</i>
                    <span>
                      <b>Survive the shift</b>
                      <small>
                        The entrance changes each round. From round two in practice, every 16 extra tiles add
                        a skiff, up to three per wave.
                      </small>
                    </span>
                  </div>
                </div>
                <button className="tg-modal-primary" onClick={() => setModal(null)}>
                  UNDERSTOOD <Check size={15} />
                </button>
              </>
            )}
            {modal === 'settings' && (
              <>
                <div className="tg-modal-eyebrow">
                  <Settings2 size={14} /> SYSTEM SETTINGS
                </div>
                <h2>Game settings</h2>
                <p>Adjust your local controls and simulation pace.</p>
                <div className="tg-setting-row">
                  <span>
                    <Volume2 size={15} />
                    <b>Sound effects</b>
                  </span>
                  <button
                    aria-label="Sound effects"
                    aria-pressed={sound}
                    className={`tg-toggle ${sound ? 'on' : ''}`}
                    onClick={() => emitSound(!sound)}
                  >
                    <i />
                  </button>
                </div>
                <div className="tg-setting-row">
                  <span>
                    <Gauge size={15} />
                    <b>Simulation speed</b>
                  </span>
                  <div className="tg-speed-control">
                    {[1, 2, 4].map((n) => (
                      <button className={p.speed === n ? 'active' : ''} onClick={() => p.setSpeed(n)}>
                        {n}×
                      </button>
                    ))}
                  </div>
                </div>
                <div className="tg-setting-row">
                  <span>
                    <FlaskConical size={15} />
                    <b>Scenario lab</b>
                  </span>
                  <button className="tg-setting-link" onClick={() => setModal('lab')}>
                    OPEN <ArrowRight size={12} />
                  </button>
                </div>
                <button
                  className="tg-modal-secondary"
                  onClick={() => {
                    returnHome()
                    setModal(null)
                  }}
                >
                  <ArrowLeft size={13} /> LEAVE MATCH
                </button>
              </>
            )}
            {modal === 'welcome' && (
              <>
                <div className="tg-modal-eyebrow">
                  <Waves size={14} /> TIDEGRID · PRACTICE
                </div>
                <h2>Play modes</h2>
                <p>
                  {standalone
                    ? 'Pick a starting layout or choose Empty to build your own maze.'
                    : 'Plan your defense and test a wave before joining a private arena.'}
                </p>
                <div>
                  BOARD SIZE
                  <div className="tg-segment">
                    {(['wide', 'compact'] as const).map((k) => (
                      <button
                        key={k}
                        className={size === k ? 'active' : ''}
                        aria-pressed={size === k}
                        onClick={() => setSize(k)}
                      >
                        {k === 'wide' ? '15 × 25' : '7 × 13'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  STARTING BOARD
                  <div className="tg-segment tg-layout-choice">
                    {(['maze', 'empty', 'C'] as const).map((k) => (
                      <button
                        key={k}
                        aria-pressed={layout === k}
                        className={layout === k ? 'active' : ''}
                        onClick={() => setLayout(k)}
                      >
                        {k === 'maze' ? 'Zigzag' : k === 'empty' ? 'Empty' : 'Classic'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  PRACTICE PLAYERS
                  <div className="tg-stepper">
                    <button aria-label="Fewer players" onClick={() => setRoomSize(Math.max(2, roomSize - 1))}>
                      <Minus size={14} />
                    </button>
                    <b>
                      {roomSize} <small>INCLUDING BOTS</small>
                    </b>
                    <button aria-label="More players" onClick={() => setRoomSize(Math.min(7, roomSize + 1))}>
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
                <button
                  className="tg-modal-primary"
                  onClick={() => {
                    setTool(null)
                    setSelected(null)
                    setMobileTab('board')
                    p.practice(roomSize, layout, size)
                    setModal(null)
                  }}
                >
                  NEW PRACTICE MATCH <Play size={14} />
                </button>
                <div className="tg-welcome-menu">
                  <button
                    onClick={() => {
                      setModal(null)
                    }}
                  >
                    <span>
                      <Play size={16} />
                    </span>
                    <b>Resume game</b>
                    <small>Return to your canal</small>
                    <ArrowRight size={14} />
                  </button>
                  {!standalone && (
                    <>
                      <button onClick={() => setModal('create')}>
                        <span>
                          <Plus size={17} />
                        </span>
                        <b>Create private room</b>
                        <small>Invite captains to a live match</small>
                        <ArrowRight size={14} />
                      </button>
                      <button onClick={() => setModal('join')}>
                        <span>
                          <ArrowRight size={16} />
                        </span>
                        <b>Join with invite</b>
                        <small>Connect to a friend’s arena</small>
                        <ArrowRight size={14} />
                      </button>
                    </>
                  )}
                  <button onClick={() => setModal('lab')}>
                    <span>
                      <FlaskConical size={16} />
                    </span>
                    <b>Open channel lab</b>
                    <small>Compare layouts against fixed waves</small>
                    <ArrowRight size={14} />
                  </button>
                </div>
                <button
                  className="tg-modal-secondary"
                  onClick={() => {
                    returnHome()
                    setModal(null)
                  }}
                >
                  RESET TO PRACTICE
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {(waiting || (planning && !online)) && mobileTab === 'board' && (
        <div className="tg-launch-fab">
          <button onClick={started}>
            <Play size={14} fill="currentColor" />{' '}
            {waiting ? (p.ready[p.me] ? 'CANCEL' : 'READY') : 'START WAVE'}
          </button>
        </div>
      )}
    </main>
  )
}
function ArrowUpRightIcon() {
  return <ArrowRight size={12} />
}
