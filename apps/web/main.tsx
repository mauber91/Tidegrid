import '@fontsource/space-grotesk/latin-400.css'
import '@fontsource/space-grotesk/latin-500.css'
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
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
