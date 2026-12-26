import { create } from 'zustand'

// Set only on an editable live link; stays null in the owner's editor.
export const useGuestStore = create(() => ({ guest: null }))
