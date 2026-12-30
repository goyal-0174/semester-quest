import { useEffect, useState } from 'react'
import { millisecondsUntilNextGreetingChange, timeGreeting, type TimeGreeting } from '@/services/personalisation'

/** Keeps a local-time greeting in sync when the page stays open across a time boundary. */
export function useTimeGreeting(name: string): TimeGreeting {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let boundaryTimer: number | undefined
    const sync = () => setNow(new Date())
    const scheduleBoundary = () => {
      const current = new Date()
      setNow(current)
      boundaryTimer = window.setTimeout(scheduleBoundary, millisecondsUntilNextGreetingChange(current))
    }
    scheduleBoundary()
    const safetyTimer = window.setInterval(sync, 60_000)
    const onVisibilityChange = () => {
      if (document.hidden) return
      if (boundaryTimer !== undefined) window.clearTimeout(boundaryTimer)
      scheduleBoundary()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      if (boundaryTimer !== undefined) window.clearTimeout(boundaryTimer)
      window.clearInterval(safetyTimer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  return timeGreeting(now, name)
}
