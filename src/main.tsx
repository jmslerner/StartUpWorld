import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { CAREER_SAVE_KEY } from './state/careerSave.ts'
import { MAP_FORGET_KEY, MAP_PLAYING_KEY } from './state/mapSave.ts'
import { SAVE_KEY } from './state/save.ts'
import { ErrorBoundary } from './ui/components/ErrorBoundary.tsx'

/**
 * After a crash, start clean: a save that breaks the app must not break it again on reload. Every save goes, each on
 * its own. The crash screen reloads the page at once, so the map career's save, in IndexedDB, is only marked here, in
 * localStorage and synchronously, beside its flag removed: the next load removes it before offering anything.
 */
const forgetSave = () => {
  for (const key of [SAVE_KEY, CAREER_SAVE_KEY, MAP_PLAYING_KEY]) {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // Storage is blocked: there is no save to forget.
    }
  }
  try {
    window.localStorage.setItem(MAP_FORGET_KEY, '1')
  } catch {
    // Storage is blocked: no flag reopens the map career, and the first screen offers its save as it finds it.
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary onReset={forgetSave}>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
