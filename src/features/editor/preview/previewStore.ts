import { create } from 'zustand'

export type DeviceSize = { width: number; height: number; label: string }
export type TextScale = 90 | 100 | 115 | 130
export type Theme = 'light' | 'dark'

export const deviceSizes: Record<string, DeviceSize> = {
  small: { width: 360, height: 640, label: '360×640' },
  default: { width: 390, height: 844, label: '390×844' },
  large: { width: 430, height: 932, label: '430×932' },
}

export const textScales: TextScale[] = [90, 100, 115, 130]

interface PreviewStore {
  isOpen: boolean
  deviceKey: keyof typeof deviceSizes
  textScale: TextScale
  theme: Theme
  toggle: () => void
  open: () => void
  close: () => void
  setDevice: (key: keyof typeof deviceSizes) => void
  setTextScale: (scale: TextScale) => void
  setTheme: (theme: Theme) => void
}

export const usePreviewStore = create<PreviewStore>((set) => ({
  isOpen: false,
  deviceKey: 'default',
  textScale: 100,
  theme: 'light',
  toggle: () => set((state) => ({ isOpen: !state.isOpen })),
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
  setDevice: (deviceKey) => set({ deviceKey }),
  setTextScale: (textScale) => set({ textScale }),
  setTheme: (theme) => set({ theme }),
}))
