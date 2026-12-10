import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'
import { ThemeContext, type VocTheme } from './theme-context'

const STORAGE_KEY = 'voc-theme'

export function ThemeProvider({ children }: PropsWithChildren) {
  const [theme, setThemeState] = useState<VocTheme>(() => {
    if (typeof window === 'undefined') {
      return 'classic'
    }

    const storedTheme = window.localStorage.getItem(STORAGE_KEY)
    return storedTheme === 'editorial' || storedTheme === 'dark' ? storedTheme : 'classic'
  })

  useEffect(() => {
    document.documentElement.dataset.vocTheme = theme
    window.localStorage.setItem(STORAGE_KEY, theme)
  }, [theme])

  const setTheme = useCallback((value: VocTheme) => {
    startTransition(() => {
      setThemeState(value)
    })
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'classic' ? 'editorial' : theme === 'editorial' ? 'dark' : 'classic')
  }, [theme, setTheme])

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
