import type { Kind } from '../../packages/shared/index.ts'
import type { ReactNode } from 'react'

function Sticker({ size, children }: { size: number; children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      stroke="#173555"
      strokeWidth={3.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}
export function Coin() {
  return (
    <Sticker size={21}>
      <ellipse cx="50" cy="54" rx="41" ry="42" strokeWidth="7" fill="#e38312" />
      <circle cx="50" cy="47" r="40" fill="#ffd84a" stroke="#82440e" strokeWidth="5" />
      <circle cx="50" cy="47" r="28" fill="#f7a818" stroke="#ffe987" strokeWidth="6" />
      <path stroke="none" fill="#ffeb72" d="M50 22l7 15 16 3-11 12 2 15-14-7-14 7 3-16-11-11 15-3Z" />
      <path d="M21 35q4-12 16-15" stroke="#fff8bf" strokeWidth="7" />
    </Sticker>
  )
}
export function Captain({ rival = false }: { rival?: boolean }) {
  return (
    <Sticker size={58}>
      {rival ? (
        <>
          <path fill="#658ebc" d="M9 90Q7 51 30 43L22 13q25-4 40 23Q81 38 96 69L80 99H29Z" />
          <path fill="#a9d1e7" stroke="none" d="M27 23q15 2 25 15L35 41ZM22 54Q47 34 72 43Q44 42 22 54" />
          <path fill="#fff5d6" d="M13 91Q44 54 93 65Q91 94 73 101H32Z" />
          <path fill="#7d3443" d="M36 76q19 5 49-6Q64 102 36 76Z" />
          <path fill="white" stroke="none" d="M48 80l5 6 3-6 6 4 2-6 6 3 2-6" />
          <ellipse cx="48" cy="55" rx="5" ry="7" fill="#172e4c" />
          <path strokeWidth="5" d="M34 45l20 8M75 51l8-5" />
          <circle cx="49" cy="54" r="2" fill="white" stroke="none" />
        </>
      ) : (
        <>
          <path fill="#cb7042" d="M15 66Q-4 46 11 39Q23 33 35 48H65Q84 31 93 47Q96 59 85 65L96 102H5Z" />
          <path fill="#fba75b" d="M13 82Q18 35 50 33Q86 32 88 84L70 99H27Z" />
          <ellipse cx="34" cy="64" rx="4" ry="6" fill="#233956" />
          <ellipse cx="66" cy="64" rx="4" ry="6" fill="#233956" />
          <path fill="#ffedbb" d="M21 80Q24 66 50 70Q76 66 80 82Q76 100 51 100Q24 100 21 80" />
          <path fill="#243651" d="M41 72Q49 68 59 72Q51 84 41 72" />
          <path d="M50 77v4q-8 8-13 1m13-1q9 8 14 0" />
          <path fill="#fffbe2" d="M16 34C-4 16 28 11 44 10Q85-4 90 18Q94 27 80 34L79 43H21Z" />
          <path fill="#244e85" d="M18 32q33-7 64-1l-1 12q-30-7-60 1Z" />
          <path fill="#3a6499" d="M21 43Q47 36 80 42Q87 52 55 50Z" />
          <circle cx="50" cy="29" r="8" fill="#ffc93c" />
          <path stroke="#fff9ad" d="M47 27l4-2" />
        </>
      )}
    </Sticker>
  )
}
export function TowerGlyph({ kind, size = 72 }: { kind: Kind; size?: number }) {
  return (
    <Sticker size={size}>
      <ellipse cx="50" cy="85" rx="40" ry="7" fill="#264d6d" stroke="none" opacity=".19" />
      {kind !== 'post' && (
        <>
          <path fill="#557c9b" d="M15 71L25 60H74L85 72V82L72 88H26L15 82Z" />
          <path fill="#a1c5d3" d="M15 71L33 63H70L85 72L72 78H28Z" />
          <path d="M29 78v9m41-8v8M47 79v8" strokeWidth="2.6" />
        </>
      )}
      {kind === 'beacon' ? (
        <>
          <path d="M36 32H64L73 73Q50 82 27 73Z" fill="#fff4cc" />
          <path fill="#ff513c" stroke="none" d="M35 41L65 41L68 53L32 54ZM30 64L70 61L72 71L28 74Z" />
          <path fill="#672740" opacity=".28" stroke="none" d="M56 34H63L71 73L58 76Z" />
          <path d="M45 76V65Q50 58 55 65V76" fill="#36475a" />
          <path d="M29 35V19H71V35Z" fill="#ffdc39" />
          <path d="M37 33V21H46V33" fill="#ffffbb" stroke="none" />
          <path d="M25 21Q27 11 50 5Q70 10 75 21Z" fill="#ff4c39" />
          <path d="M36 16L48 10" stroke="#ffbd7f" strokeWidth="4" />
          <path d="M24 34H76L70 41H30Z" fill="#cf4232" />
          <path d="M18 23L7 19M19 31L9 33M81 22L92 18M81 30L93 32" stroke="#c8750d" strokeWidth="4" />
        </>
      ) : kind === 'chime' ? (
        <>
          <path d="M26 75L34 45H66L74 75Z" fill="#d3535a" />
          <path d="M34 71L38 47H47L45 74" stroke="none" fill="#fb8b68" />
          <circle cx="50" cy="20" r="11" fill="#c06b26" />
          <circle cx="50" cy="59" r="10" fill="#ff9f23" />
          <path d="M22 55Q29 50 29 37Q28 16 49 16Q71 16 71 36Q71 49 79 55Z" fill="#ffc229" />
          <path d="M36 41Q36 25 47 24" stroke="#fff7a4" strokeWidth="7" />
          <path fill="#e5831e" stroke="none" d="M54 19Q72 25 65 53H74L69 35Q67 20 54 19" />
          <rect x="18" y="51" width="64" height="10" rx="5" fill="#ffdb52" />
          <path d="M13 26Q5 34 10 44M86 26Q95 34 90 44" strokeWidth="4" />
        </>
      ) : kind === 'eddy' ? (
        <>
          <path fill="#8860d6" d="M26 69L38 30H62L74 69L49 78Z" />
          <path fill="#593491" d="M48 75L54 38H63L72 68Z" />
          <path d="M25 52L19 28L38 45L50 29L63 45L83 27L75 53L50 62Z" fill="#ffd554" />
          <path d="M50 5L67 23L61 41L50 50L33 24Z" fill="#70faff" />
          <path d="M50 6L51 34L34 24Z" fill="#fff" stroke="none" />
          <path d="M51 34L65 24L60 40L50 47L37 28Z" fill="#3386ec" stroke="none" />
          <path d="M18 57C-17 35 89 17 90 37" stroke="#50f4ff" strokeWidth="5" />
        </>
      ) : (
        <>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={['translate(2 10)', 'translate(50 14)', 'translate(26 0)'][i]}>
              <path d="M5 23H43V72Q25 84 5 72Z" fill="#ae5626" />
              <path stroke="none" fill="#e4883e" d="M7 27L31 25V74L7 71Z" />
              <path d="M14 27L15 67M25 50V69" stroke="#ffb460" />
              <ellipse cx="24" cy="22" rx="19" ry="10" fill="#ffd18b" />
              <ellipse cx="24" cy="22" rx="10" ry="5" stroke="#b9703c" strokeWidth="2.5" />
              <path d="M4 38Q24 47 44 38V49Q27 57 4 49Z" fill="#536c85" />
              <circle cx="18" cy="46" r="2" fill="white" stroke="none" />
            </g>
          ))}
        </>
      )}
    </Sticker>
  )
}
export function BoatGlyph({ hull = 'skiff', size = 68 }: { hull?: string; size?: number }) {
  const heavy = hull === 'barge',
    fast = hull === 'glider'
  return (
    <Sticker size={size}>
      <ellipse cx="50" cy="82" rx="44" ry="9" fill="#5ecce8" stroke="none" />
      {heavy ? (
        <>
          <rect x="19" y="23" rx="4" width="40" height="42" fill="#b03e3e" />
          <path d="M16 26h46l-7-12H25Z" fill="#ff634b" />
          <path fill="#6d89a1" d="M67 47V16h13v31ZM61 14h24v9H61Z" />
          <path fill="#ffdb77" d="M27 33h24v14H27z" />
          <path d="M39 33v14" />
        </>
      ) : (
        <>
          <path d="M48 61V9" stroke="#693d2d" strokeWidth="5" />
          <path fill={fast ? '#8459df' : '#ff5348'} d="M49 6L72 12L49 19Z" />
          <path fill={fast ? '#7765ed' : '#ff6947'} d="M43 17L43 55H8Q29 42 43 17Z" />
          <path fill="#fffae1" d="M53 22Q80 33 85 53H53Z" />
          <path stroke="none" fill={fast ? '#8dcaff' : '#ffb249'} d="M56 34Q73 39 78 47H56Z" />
          <path d="M20 48L40 36V44L27 51Z" fill="#fff2d1" stroke="none" />
        </>
      )}
      <path
        fill={heavy ? '#3b5975' : fast ? '#366cca' : '#ae5c30'}
        d="M6 58Q57 63 95 52L80 78Q56 89 21 78Z"
      />
      <path fill={heavy ? '#f26d53' : '#ffc958'} d="M5 55Q49 60 95 50V58Q53 68 9 63Z" />
      {[30, 49, 68].map((x, i) => (
        <circle key={x} cx={x} cy={i === 2 ? 69 : 72} r="4.3" fill="#bcefff" />
      ))}
      <path d="M10 79Q18 86 28 80Q36 89 47 83M60 82Q71 88 82 80L93 82" stroke="#eafffe" strokeWidth="4" />
    </Sticker>
  )
}
