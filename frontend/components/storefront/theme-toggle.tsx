import { useState } from "react"
import { MoonIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

const STORAGE_KEY = "dewa-jam-theme"

function getInitialDark(): boolean {
  if (typeof window === "undefined") return false
  const stored = window.localStorage.getItem(STORAGE_KEY)
  if (stored === "dark") return true
  if (stored === "light") return false
  return document.documentElement.classList.contains("dark")
}

function applyThemeInstant(nextDark: boolean) {
  const root = document.documentElement
  root.classList.add("theme-switching")
  root.classList.toggle("dark", nextDark)
  root.style.colorScheme = nextDark ? "dark" : "light"
  // Force style flush while transitions are disabled so switching is 1-frame instant
  void window.getComputedStyle(root).opacity
  requestAnimationFrame(() => {
    root.classList.remove("theme-switching")
  })
  window.localStorage.setItem(STORAGE_KEY, nextDark ? "dark" : "light")
}

export function ThemeToggle() {
  const [dark, setDark] = useState<boolean>(getInitialDark)

  function handleToggle() {
    const next = !dark
    applyThemeInstant(next)
    setDark(next)
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={dark ? "Beralih ke mode terang" : "Beralih ke mode gelap"}
      title={dark ? "Mode terang" : "Mode gelap"}
      onClick={handleToggle}
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </Button>
  )
}
