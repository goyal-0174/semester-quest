import type { ReactNode } from 'react'
import { TopNav } from '@/components/layout/TopNav'

interface AppShellProps {
  children: ReactNode
}

/**
 * Primary responsive application shell with skip link, sticky header,
 * main workspace region, and restrained academic footer.
 */
export function AppShell({ children }: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <TopNav />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10 lg:px-8"
      >
        {children}
      </main>

      <footer className="border-t border-[#d8d2c3] bg-parchment/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-ink-muted sm:px-6 lg:px-8">
          <p className="m-0">
            Semester Quest &middot; Living Learning Archipelago
          </p>
          <p className="m-0">
            Recall &middot; Explanation &middot; Application &middot; Delayed Retention
          </p>
        </div>
      </footer>
    </div>
  )
}
