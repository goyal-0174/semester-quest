import { useState } from 'react'
import { BarChart3, Bell, CalendarDays, Compass, Home, Settings, Sparkles, X } from 'lucide-react'
import type { KnowledgeState3D, SubjectIsland } from '@/types/archipelago'

interface Props {
  islands: SubjectIsland[]
  motionPaused: boolean
  stateFilter: KnowledgeState3D | 'all'
  onFilterChange: (filter: KnowledgeState3D | 'all') => void
  onHome: () => void
  onInsights: () => void
  onOpenTasks: () => void
  onToggleMotion: () => void
}

export function HomepageHeader({ islands, motionPaused, stateFilter, onFilterChange, onHome, onInsights, onOpenTasks, onToggleMotion }: Props) {
  const [menu, setMenu] = useState<'settings' | 'notifications' | 'profile' | null>(null)
  const pending = islands.flatMap((island) => island.chapters.filter((chapter) => chapter.state === 'fading' || chapter.state === 'under_construction')).length
  const toggle = (target: typeof menu) => setMenu((current) => current === target ? null : target)

  return <>
    <header className="pointer-events-auto absolute inset-x-4 top-4 z-20 mx-auto flex max-w-[1540px] items-center justify-between gap-3 rounded-full border border-white/65 bg-white/75 px-4 py-2.5 text-slate-800 shadow-[0_8px_35px_rgba(30,41,59,.12)] backdrop-blur-xl md:inset-x-7 md:px-6">
      <button onClick={onHome} className="flex shrink-0 items-center gap-2.5 text-left" aria-label="Semester Quest home"><span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-indigo-900 to-slate-700 text-white shadow"><Compass className="h-5 w-5"/></span><span className="hidden text-[15px] font-extrabold tracking-tight text-slate-900 sm:inline">Semester Quest</span></button>
      <nav className="flex items-center gap-1" aria-label="Main navigation"><button onClick={onHome} className="flex items-center gap-2 rounded-full bg-indigo-950 px-3.5 py-2 text-xs font-bold text-white shadow-sm md:px-5"><Home className="h-4 w-4"/><span>Home</span></button><button onClick={onInsights} className="flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-900/5 hover:text-slate-900 md:px-4"><BarChart3 className="h-4 w-4"/><span className="hidden sm:inline">Insights</span></button><button onClick={() => toggle('settings')} aria-expanded={menu === 'settings'} className="flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-900/5 hover:text-slate-900 md:px-4"><Settings className="h-4 w-4"/><span className="hidden sm:inline">Settings</span></button></nav>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2"><button onClick={onOpenTasks} className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white/65 px-3 py-1.5 text-left text-[10px] leading-tight text-slate-500 transition hover:bg-white sm:flex"><CalendarDays className="h-4 w-4 text-indigo-700"/><span>Practice ideas<br/><strong className="text-slate-800">Open suggestions</strong></span></button><span className="hidden h-7 w-px bg-slate-300 sm:block"/><button onClick={() => toggle('notifications')} aria-label={`Notifications, ${pending} revision priorities`} aria-expanded={menu === 'notifications'} className="relative rounded-full p-2 text-slate-600 hover:bg-white"><Bell className="h-5 w-5"/>{pending > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white"/>}</button><button onClick={() => toggle('profile')} aria-label="Open profile" aria-expanded={menu === 'profile'} className="grid h-9 w-9 place-items-center rounded-full bg-indigo-950 text-xs font-bold text-white shadow-sm">VG</button></div>
    </header>
    {menu && <div className="pointer-events-auto absolute right-5 top-[4.65rem] z-30 w-[min(90vw,20rem)] rounded-2xl border border-white/60 bg-white/95 p-4 text-slate-800 shadow-2xl backdrop-blur-xl md:right-12">
      <div className="flex items-center justify-between"><h2 className="m-0 text-sm font-bold">{menu === 'settings' ? 'Preferences' : menu === 'notifications' ? 'Revision alerts' : 'Your profile'}</h2><button onClick={() => setMenu(null)} aria-label="Close menu" className="rounded-lg p-1 hover:bg-slate-100"><X className="h-4 w-4"/></button></div>
      {menu === 'settings' && <div className="mt-3"><p className="m-0 text-sm text-slate-600">Reduce environmental motion</p><button onClick={onToggleMotion} className="mt-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50">Motion {motionPaused ? 'paused' : 'playing'} · Click to {motionPaused ? 'resume' : 'pause'}</button></div>}
      {menu === 'notifications' && <div className="mt-3"><p className="m-0 text-sm text-slate-600">{pending ? `${pending} chapters need attention across your subjects.` : 'You are all caught up.'}</p><button onClick={() => { setMenu(null); onInsights() }} className="mt-3 text-xs font-bold text-indigo-700">Review learning insights →</button></div>}
      {menu === 'profile' && <div className="mt-3"><p className="m-0 text-sm font-semibold">Vani Goyal</p><p className="m-0 mt-1 text-xs text-slate-500">Fall 2026 · Learning workspace</p><p className="mb-0 mt-3 flex items-center gap-1.5 text-xs text-emerald-700"><Sparkles className="h-3.5 w-3.5"/>Personal learning profile</p></div>}
    </div>}
    <div className="pointer-events-none absolute left-6 right-6 top-[5.5rem] z-10 mx-auto max-w-[1540px] md:left-12 md:right-12 md:top-[5.75rem]"><p className="m-0 max-w-[calc(100vw-3rem)] text-[clamp(1.45rem,3.15vw,3.05rem)] font-extrabold leading-[1.08] tracking-[-0.045em] text-[#12203b] drop-shadow-[0_1px_0_rgba(255,255,255,.6)] md:max-w-[34rem] xl:max-w-[64rem]">Your semester. Your knowledge. Your journey.</p><span className="mt-3 block h-[3px] w-16 rounded-full bg-amber-500/90"/><p className="m-0 mt-2 text-sm font-medium tracking-wide text-slate-700 md:text-base">Explore. Learn. Retain.</p></div>
    <div aria-label="Filter chapter buildings by learning state" className="pointer-events-auto absolute left-6 top-[13.3rem] z-10 flex max-w-[calc(100vw-3rem)] gap-1.5 overflow-x-auto rounded-2xl border border-slate-300/90 bg-white/90 p-1.5 shadow-md backdrop-blur-md md:left-12 md:top-[16rem]">
      {([['all', 'All states'], ['solid', 'Solid · demonstrated'], ['fading', 'Revisit'], ['under_construction', 'In progress'], ['dashed_ghost', 'Unstudied']] as const).map(([filter, label]) => <button key={filter} onClick={() => onFilterChange(filter)} aria-pressed={stateFilter === filter} className={`shrink-0 rounded-xl border px-3 py-1.5 text-[10px] font-semibold transition md:text-[11px] ${stateFilter === filter ? 'border-slate-900 bg-slate-900 text-white shadow-sm' : 'border-transparent bg-stone-50 text-slate-700 hover:border-stone-300 hover:bg-white'}`}>{label}</button>)}
    </div>
  </>
}
