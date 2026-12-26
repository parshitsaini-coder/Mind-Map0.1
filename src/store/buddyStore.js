import { create } from 'zustand'

export const useBuddyStore = create((set) => ({
  open: false,
  toggle: () => set((s) => ({ open: !s.open })),
}))
