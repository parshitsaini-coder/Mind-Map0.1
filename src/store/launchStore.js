import { create } from 'zustand'

// The launch screen shows on every app start, so this is deliberately NOT
// persisted: a refresh always lands back on "pick a workspace".
export const useLaunchStore = create((set) => ({
  visible: true,
  show: () => set({ visible: true }),
  hide: () => set({ visible: false }),
}))
