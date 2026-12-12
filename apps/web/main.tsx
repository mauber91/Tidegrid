import { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { Game } from './Game.tsx'
import { Controller } from './controller.ts'
const client = new Controller()
function App() {
  const props = useSyncExternalStore(client.subscribe, client.getView)
  return <Game {...props} />
}
createRoot(document.getElementById('root')!).render(<App />)
