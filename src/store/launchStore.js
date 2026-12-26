import { create } from 'zustand'

// Whether the start screen appears when the app opens. Only this choice is
// saved; the toolbar toggle sets it, and the logo opens the screen any time.
const KEY = 'mindmap-start-screen'

function readPref() {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export const useLaunchStore = create((set, get) => ({
  visible: readPref(),
  startScreen: readPref(),
  show: () => set({ visible: true }),
  hide: () => set({ visible: false }),
  toggleStartScreen: () => {
    const startScreen = !get().startScreen
    try {
      localStorage.setItem(KEY, startScreen ? 'on' : 'off')
    } catch {
      // Storage blocked: the choice lasts until the page is closed.
    }
    set({ startScreen })
  },
}))
