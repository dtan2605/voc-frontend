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

const THEME_COLORS: Record<VocTheme, string> = {
  light: '#f3f0e7',
  dark: '#14120f',
}

export function ThemeProvider({ children }: PropsWithChildren) {
  const [theme, setThemeState] = useState<VocTheme>(() => {
    if (typeof window === 'undefined') {
      return 'light'
    }

    const storedTheme = window.localStorage.getItem(STORAGE_KEY)
    // 'editorial' and 'classic' were the old three-theme model; both map to light.
    return storedTheme === 'dark' ? 'dark' : 'light'
  })

  useEffect(() => {
    document.documentElement.dataset.vocTheme = theme
    window.localStorage.setItem(STORAGE_KEY, theme)
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME_COLORS[theme])
  }, [theme])

  const setTheme = useCallback((value: VocTheme) => {
    startTransition(() => {
      setThemeState(value)
    })
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'light' ? 'dark' : 'light')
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
