import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * The modules the map lab shares with the game's map career: the map's rules, its scene builder, its words and its
 * layout. They go to a chunk of their own, so a chunk the game loads never imports them from the map lab's entry,
 * which would run the lab in the game. Only these: what they import is chunked as before (onlyExplicitManualChunks),
 * so the race's first load does not gain this chunk through the config and the engine they share with it.
 */
const MAP_SHARED = [
  '/src/map/',
  '/src/ai/map/',
  '/src/scene/mapScene.ts',
  '/src/ui/map/cityLabels.ts',
  '/src/world/map/mapLayout.ts',
  '/src/world/map/mapWords.ts',
]

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: { main: 'index.html', lab: 'office-lab.html', mapLab: 'map-lab.html' },
      output: {
        manualChunks: (id) => (MAP_SHARED.some((path) => id.includes(path)) ? 'mapShared' : undefined),
        onlyExplicitManualChunks: true,
      },
    },
  },
})
