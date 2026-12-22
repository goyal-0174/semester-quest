import { useId, useState } from 'react'
import { Menu } from 'lucide-react'
import crestUrl from '@/assets/crest.svg'
import { SHELL_NAV_ITEMS } from '@/data/shellData'
import { useResponsiveNav } from '@/hooks/useResponsiveNav'
import type { NavItemId } from '@/types/shell'

/**
 * Responsive site header and navigation landmark.
 * Collapses into a native Popover menu when links do not fit on a single row.
 */
export function TopNav() {
  const menuId = useId()
  const { headerRef, innerRef, menuRef, isWide } = useResponsiveNav()
  const [activeId, setActiveId] = useState<NavItemId>('world')

  const handleNavClick = (id: NavItemId) => {
    setActiveId(id)
    if (!isWide && menuRef.current?.matches(':popover-open')) {
      menuRef.current.hidePopover?.()
    }
  }

  return (
    <header ref={headerRef} className="site-header">
      <div
        ref={innerRef}
        className="header-inner mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8"
      >
        <a
          href="#world"
          onClick={() => setActiveId('world')}
          className="flex items-center gap-3 rounded-xl py-1 pr-2 text-ink no-underline"
        >
          <img
            src={crestUrl}
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 shrink-0"
          />
          <span className="flex flex-col leading-tight">
            <span className="font-display text-lg font-semibold tracking-tight text-forest-deep">
              Semester Quest
            </span>
            <span className="text-xs font-medium text-ink-muted">
              University Learning Companion
            </span>
          </span>
        </a>

        <nav className="site-nav flex items-center gap-3" aria-label="Primary">
          <button
            type="button"
            className="menu-button iso-tile inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold text-forest-deep transition-colors hover:bg-sage-soft"
            popoverTarget={menuId}
            popoverTargetAction="toggle"
            aria-controls={menuId}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span>Menu</span>
          </button>

          <ul
            ref={menuRef}
            id={menuId}
            className="site-menu list-none"
            popover="auto"
          >
            {SHELL_NAV_ITEMS.map((item) => {
              const isCurrent = activeId === item.id
              return (
                <li key={item.id}>
                  <a
                    href={item.href}
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={() => handleNavClick(item.id)}
                    className="nav-link w-full"
                  >
                    {item.label}
                  </a>
                </li>
              )
            })}
          </ul>

          <span className="hidden items-center gap-1.5 rounded-full border border-[#8fb095] bg-sage-soft px-3 py-1 text-xs font-semibold text-forest-deep sm:inline-flex">
            <span
              className="h-2 w-2 rounded-full bg-forest"
              aria-hidden="true"
            />
            Fall Term &middot; Live Atlas
          </span>
        </nav>
      </div>
    </header>
  )
}
