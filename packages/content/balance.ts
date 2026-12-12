/** Run with `npx tsx packages/content/balance.ts` for a deterministic bot matchup report. */
import { pathToFileURL } from 'node:url'
import { botDraft } from './index.ts'
import { advance, lock, planning, seat, settle } from '../simulation/index.ts'

type Result = {
  styles: [number, number]
  winner: number[]
  rounds: number
  hp: [number, number]
  dealt: [number, number]
}

export function runBalanceReport(): Result[] {
  const results: Result[] = []
  for (let a = 0; a < 3; a++)
    for (let b = 0; b < 3; b++) {
      const styles: [number, number] = [a, b]
      let state = planning([seat(`Style ${a}`, true), seat(`Style ${b}`, true)])
      while (state.phase === 'plan') {
        const drafts = state.seats.map((s, i) => botDraft(s, state.round, styles[i]!))
        const battle = lock(state, drafts)
        while (battle.view.tick < 440) advance(battle)
        state = settle(battle)
      }
      results.push({
        styles,
        winner: state.winners,
        rounds: state.round,
        hp: [state.seats[0]!.hp, state.seats[1]!.hp],
        dealt: [state.seats[0]!.damage, state.seats[1]!.damage],
      })
    }
  return results
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = runBalanceReport()
  console.log('Tidegrid bot balance · deterministic style round robin')
  for (const r of rows) {
    const outcome =
      r.winner.length === 0 ? 'draw' : r.winner.length > 1 ? 'shared win' : `seat ${r.winner[0]! + 1}`
    console.log(
      `style ${r.styles[0]} vs ${r.styles[1]}: ${outcome}; round ${r.rounds}; HP ${r.hp.join('-')}; damage dealt ${r.dealt.join('-')}`,
    )
  }
  const wins = [0, 0, 0]
  for (const r of rows) for (const w of r.winner) wins[r.styles[w]!]!++
  console.log(`wins by style: ${wins.join(', ')}`)
}
