import {
  BookOpen,
  Compass,
  FolderTree,
  Layers,
  Palette,
  Sparkles,
} from 'lucide-react'
import { SurfaceCard } from '@/components/ui/SurfaceCard'
import { MODULAR_DIRECTORIES, SEMESTER_PALETTE } from '@/data/shellData'

/**
 * Initial Workspace Shell view.
 * Establishes the soft-isometric university aesthetic, palette tokens,
 * and modular directory readiness before domain modules are built.
 */
export function WorkspaceShellPage() {
  return (
    <div className="space-y-8">
      <SurfaceCard as="section" id="workspace" accent="forest">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-center">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#b8c7b9] bg-sage-soft px-3.5 py-1 text-xs font-semibold tracking-wide text-forest-deep">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Environment Initialized</span>
            </div>

            <h1 className="m-0 text-3xl font-semibold leading-tight sm:text-4xl">
              A calm, structured home for semester-long mastery.
            </h1>

            <p className="m-0 max-w-prose text-base text-ink-muted">
              Semester Quest is configured with React, TypeScript, Vite,
              Tailwind CSS, Lucide icons, and GitHub Pages path support. This
              application shell establishes the typography, color tokens, and
              modular architecture ready for the next development phase.
            </p>
          </div>

          <div className="iso-tile rounded-2xl bg-parchment/70 p-5">
            <h2 className="m-0 mb-3 flex items-center gap-2 text-lg font-semibold text-forest-deep">
              <Sparkles className="h-4 w-4 text-gold" aria-hidden="true" />
              <span>Core Pedagogical Pillars</span>
            </h2>
            <ul className="m-0 grid list-none gap-2.5 p-0 text-sm text-ink">
              <li className="flex items-center gap-2.5 rounded-xl bg-ivory-card px-3.5 py-2.5 border border-[#d8d2c3]">
                <BookOpen className="h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
                <span>Active recall &amp; conceptual explanation</span>
              </li>
              <li className="flex items-center gap-2.5 rounded-xl bg-ivory-card px-3.5 py-2.5 border border-[#d8d2c3]">
                <Layers className="h-4 w-4 shrink-0 text-slate-blue" aria-hidden="true" />
                <span>Applied problem solving &amp; delayed retention</span>
              </li>
              <li className="flex items-center gap-2.5 rounded-xl bg-ivory-card px-3.5 py-2.5 border border-[#d8d2c3]">
                <Compass className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
                <span>Soft-isometric progression workspace (upcoming)</span>
              </li>
            </ul>
          </div>
        </div>
      </SurfaceCard>

      <div className="grid gap-8 lg:grid-cols-2">
        <SurfaceCard as="section" id="identity" accent="blue">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="m-0 flex items-center gap-2.5 text-2xl font-semibold">
              <Palette className="h-5 w-5 text-slate-blue" aria-hidden="true" />
              <span>Visual Identity Palette</span>
            </h2>
            <span className="rounded-lg bg-pastel-blue/70 px-2.5 py-1 text-xs font-semibold text-slate-blue">
              5 Core Tokens
            </span>
          </div>

          <ul className="m-0 grid list-none gap-3 p-0">
            {SEMESTER_PALETTE.map((token) => (
              <li
                key={token.name}
                className="flex items-center justify-between gap-4 rounded-xl border border-[#d8d2c3] bg-ivory px-3.5 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`h-9 w-9 shrink-0 rounded-xl shadow-xs ${token.swatchClass}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="m-0 text-sm font-semibold text-ink">
                      {token.name}
                    </p>
                    <p className="m-0 truncate text-xs text-ink-muted">
                      {token.role}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <code className="rounded bg-parchment px-1.5 py-0.5 text-xs font-medium text-forest-deep">
                    {token.hex}
                  </code>
                  <p className="m-0 mt-0.5 text-[11px] text-ink-muted">
                    {token.contrastNote}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </SurfaceCard>

        <SurfaceCard as="section" id="structure" accent="gold">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="m-0 flex items-center gap-2.5 text-2xl font-semibold">
              <FolderTree className="h-5 w-5 text-forest" aria-hidden="true" />
              <span>Modular Architecture</span>
            </h2>
            <span className="rounded-lg bg-gold-soft px-2.5 py-1 text-xs font-semibold text-[#5a4212]">
              Vite + TS
            </span>
          </div>

          <dl className="m-0 grid gap-2.5">
            {MODULAR_DIRECTORIES.map((slot) => (
              <div
                key={slot.folder}
                className="rounded-xl border border-[#d8d2c3] bg-ivory px-3.5 py-2.5"
              >
                <dt className="font-mono text-xs font-semibold text-forest">
                  {slot.folder}
                </dt>
                <dd className="m-0 mt-0.5 text-sm text-ink-muted">
                  {slot.purpose}
                </dd>
              </div>
            ))}
          </dl>
        </SurfaceCard>
      </div>
    </div>
  )
}
