import { useEffect, useRef, useState } from 'react'

/**
 * Measures whether the header's inline navigation fits without overflowing,
 * toggling `isWide` and synchronizing the native `popover` attribute on the menu list.
 */
export function useResponsiveNav() {
  const headerRef = useRef<HTMLElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)
  const [isWide, setIsWide] = useState(false)

  useEffect(() => {
    const header = headerRef.current
    const inner = innerRef.current
    const menu = menuRef.current
    if (!header || !inner || !menu) return

    let lastHeaderWidth = header.getBoundingClientRect().width
    let rafId = 0

    const measure = () => {
      const wasOpen = menu.matches(':popover-open')

      header.classList.add('is-measuring', 'is-wide')
      menu.removeAttribute('popover')

      const fits = inner.scrollWidth <= inner.clientWidth

      if (!fits) {
        header.classList.remove('is-wide')
        menu.setAttribute('popover', 'auto')
        if (wasOpen && typeof menu.showPopover === 'function') {
          try {
            menu.showPopover()
          } catch {
            // Ignore if popover cannot be reopened during transition
          }
        }
      }

      setIsWide(fits)

      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        header.classList.remove('is-measuring')
      })
    }

    measure()

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === header) {
          const nextWidth = entry.contentRect.width
          const currentlyWide = header.classList.contains('is-wide')
          // While collapsed, only remeasure when the header grows
          if (currentlyWide || nextWidth > lastHeaderWidth) {
            measure()
          }
          lastHeaderWidth = nextWidth
        } else {
          measure()
        }
      }
    })

    observer.observe(header)
    observer.observe(menu)

    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [])

  return { headerRef, innerRef, menuRef, isWide }
}
