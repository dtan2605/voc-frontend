import { createContext } from 'react'

export type VocTheme = 'classic' | 'editorial' | 'dark'

export interface ThemeContextValue {
  theme: VocTheme
  setTheme: (theme: VocTheme) => void
  toggleTheme: () => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)
