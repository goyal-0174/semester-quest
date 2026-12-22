import { useMemo, useState } from 'react'
import { ArrowRight, BarChart3, BookOpenCheck, CheckCircle2, ChevronRight, CirclePlay, Lightbulb, Users, X, Zap } from 'lucide-react'
import { hasDemonstratedEvidence } from '@/data/archipelagoData'
import type { ChapterBuilding, SubjectId, SubjectIsland } from '@/types/archipelago'

interface Props {
  islands: SubjectIsland[]
  onOpenChapter: (chapter: ChapterBuilding) => void
  onOpenObservatory: (subjectId: SubjectId) => void
  onViewInsights: () => void
}

export function HomepageDashboardPanels({ islands, onOpenChapter, onOpenObservatory, onViewInsights }: Props) {
  const [showAll, setShowAll] = useState(false)
  const [squadOpen, setSquadOpen] = useState(false)
  const [joined, setJoined] = useState(false)
  const subjects = islands ?? []
  const chapters = useMemo(() => subjects.flatMap((island) => (island.chapters ?? []).map((chapter) => ({ island, chapter }))), [subjects])
  const priority = useMemo(() => [...chapters].sort((a, b) => {
    const studiedA = hasDemonstratedEvidence(a.chapter)
    const studiedB = hasDemonstratedEvidence(b.chapter)
    return Number(studiedB) - Number(studiedA) || b.chapter.revisionPriority - a.chapter.revisionPriority
  }), [chapters])
  const suggested = priority.slice(0, showAll ? priority.length : 4)
  const isUnstudied = (chapter: ChapterBuilding) => chapter.state === 'dashed_ghost' || chapter.stage === 0
  const statusOf = (chapter: ChapterBuilding) => isUnstudied(chapter) ? 'Unstudied' : chapter.state === 'solid' ? 'Solid' : chapter.state === 'fading' ? 'Revisit' : 'In progress'
  const open = (item: typeof priority[number] | undefined) => { if (item) onOpenChapter(item.chapter) }
  const total = chapters.length

  return <>
    <section id="home-panels" className="relative z-10 -mt-7 px-4 pb-10 md:-mt-10 md:px-7">
      <div className="mx-auto grid max-w-[1540px] gap-4 lg:grid-cols-[1.05fr_1.02fr_0.93fr]">
        <article id="learning-progress" className="rounded-2xl border border-stone-200 bg-[#fffdfa] p-5 text-slate-900 shadow-sm md:p-6">
          <div className="flex items-center justify-between gap-3"><h2 className="m-0 flex items-center gap-2.5 text-[17px] font-bold tracking-tight"><span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-800"><BarChart3 className="h-[18px] w-[18px]"/></span>Learning Progress</h2>{subjects.length > 0 && <button onClick={() => onOpenObservatory(subjects[0].id)} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-emerald-800">View Details <ArrowRight className="h-3.5 w-3.5"/></button>}</div>
          <p className="mb-0 mt-2 text-xs font-medium text-slate-500">Sample learning profile · local state</p>
          <div className="mt-4 rounded-xl bg-stone-50 px-4 py-3"><strong className="text-xl font-bold">{total}</strong><span className="ml-2 text-sm text-slate-600">current chapter records across {subjects.length} subjects</span></div>
          <div className="mt-4 space-y-3">{subjects.map((island) => {
            const entries = chapters.filter(({ island: entryIsland }) => entryIsland.id === island.id)
            const solid = entries.filter(({ chapter }) => chapter.state === 'solid').length
            const revisit = entries.filter(({ chapter }) => chapter.state === 'fading').length
            const progress = entries.filter(({ chapter }) => chapter.state === 'under_construction').length
            const unstudied = entries.filter(({ chapter }) => isUnstudied(chapter)).length
            const count = entries.length
            return <div key={island.id}><div className="mb-1.5 flex items-center justify-between gap-2 text-xs"><span className="font-semibold text-slate-700">{island.name.replace(/ Island$/, '')}</span><span className="text-[10px] text-slate-500">{solid} solid · {revisit} revisit · {progress} in progress · {unstudied} unstudied</span></div><div className="flex h-2 overflow-hidden rounded-full bg-stone-200" aria-label={`${island.name.replace(/ Island$/, '')}: ${solid} solid, ${revisit} revisit, ${progress} in progress, ${unstudied} unstudied`}>{count > 0 && <><span className="bg-emerald-700" style={{ width: `${solid / count * 100}%` }}/><span className="bg-amber-600" style={{ width: `${revisit / count * 100}%` }}/><span className="bg-sky-600" style={{ width: `${progress / count * 100}%` }}/><span className="bg-stone-300" style={{ width: `${unstudied / count * 100}%` }}/></>}</div></div>
          })}{subjects.length === 0 && <p className="m-0 py-3 text-sm text-slate-500">No subjects or chapter records are available yet.</p>}</div>
          <button onClick={onViewInsights} className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950">Open insights <ArrowRight className="h-3.5 w-3.5"/></button>
        </article>

        <article id="upcoming-tasks" className="rounded-2xl border border-stone-200 bg-[#fffdfa] p-5 text-slate-900 shadow-sm md:p-6"><div className="flex items-center justify-between gap-3"><h2 className="m-0 flex items-center gap-2.5 text-[17px] font-bold tracking-tight"><span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-800"><CheckCircle2 className="h-[18px] w-[18px]"/></span>Suggested practice</h2><button onClick={() => setShowAll((value) => !value)} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-emerald-800">{showAll ? 'Show less' : 'View all'} <ArrowRight className="h-3.5 w-3.5"/></button></div>
          <p className="mb-0 mt-2 text-xs text-slate-500">Suggestions use current chapter state and revision priority; no schedule or history is recorded.</p>
          <div className="mt-3 divide-y divide-stone-200">{suggested.map(({ island, chapter }) => {
            const unstudied = isUnstudied(chapter)
            const status = statusOf(chapter)
            return <button key={`${island.id}-${chapter.shortCode}`} onClick={() => onOpenChapter(chapter)} className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-emerald-50/60"><span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${unstudied ? 'bg-stone-100 text-stone-600' : 'bg-amber-50 text-amber-800'}`}>{unstudied ? 'Baseline' : status}</span><span className="min-w-0 flex-1"><strong className="block truncate text-sm font-semibold text-slate-800">{chapter.name}</strong><span className="block truncate text-xs text-slate-500">{island.name} · {unstudied ? 'Not yet studied' : `priority ${chapter.revisionPriority}`}</span></span><ChevronRight className="h-4 w-4 shrink-0 text-slate-400"/></button>
          })}{total === 0 && <p className="m-0 py-5 text-sm text-slate-500">No chapters available to suggest.</p>}</div>
        </article>

        <article className="rounded-2xl border border-stone-200 bg-[#fffdfa] p-5 text-slate-900 shadow-sm md:p-6"><h2 className="m-0 flex items-center gap-2.5 text-[17px] font-bold tracking-tight"><span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-800"><Zap className="h-[18px] w-[18px]"/></span>Quick Actions</h2><div className="mt-4 grid grid-cols-2 gap-2"><button onClick={() => open(priority[0])} disabled={!priority.length} className="flex min-h-[64px] items-center gap-2 rounded-xl border border-stone-200 bg-white p-3 text-left text-xs font-semibold transition hover:border-emerald-300 disabled:opacity-50"><CirclePlay className="h-5 w-5 shrink-0 text-emerald-700"/>Open suggested chapter</button><button onClick={() => setSquadOpen(true)} className="flex min-h-[64px] items-center gap-2 rounded-xl border border-stone-200 bg-white p-3 text-left text-xs font-semibold transition hover:border-emerald-300"><Users className="h-5 w-5 shrink-0 text-slate-600"/>Study squad demo</button><button onClick={onViewInsights} className="flex min-h-[64px] items-center gap-2 rounded-xl border border-stone-200 bg-white p-3 text-left text-xs font-semibold transition hover:border-emerald-300"><BarChart3 className="h-5 w-5 shrink-0 text-emerald-700"/>View insights</button><button onClick={() => { if (subjects[0]) onOpenObservatory(subjects[0].id) }} disabled={!subjects.length} className="flex min-h-[64px] items-center gap-2 rounded-xl border border-stone-200 bg-white p-3 text-left text-xs font-semibold transition hover:border-emerald-300 disabled:opacity-50"><BookOpenCheck className="h-5 w-5 shrink-0 text-amber-700"/>Explore subjects</button></div><p className="mb-0 mt-3 text-[10px] text-slate-500">Actions open your sample learning workspace.</p></article>
      </div>
    </section>
    {squadOpen && <div role="dialog" aria-modal="true" aria-labelledby="squad-heading" className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm"><div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl"><div className="flex items-start justify-between"><div><p className="m-0 text-xs font-bold uppercase tracking-widest text-emerald-700">Study together · Demo</p><h2 id="squad-heading" className="mb-0 mt-1 text-xl font-bold">Semester learning squad</h2></div><button onClick={() => setSquadOpen(false)} aria-label="Close squad panel" className="rounded-lg p-2 hover:bg-stone-100"><X className="h-4 w-4"/></button></div><p className="mt-3 text-sm leading-relaxed text-slate-600">A prototype space for retrieval practice and teach-backs. Squad membership is a local demo until collaboration services are connected.</p><div className="mt-4 rounded-xl bg-stone-50 p-4"><div className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4 text-emerald-700"/> Study squad prototype</div><p className="mb-0 mt-1 text-xs text-slate-500">Example group · demo only</p></div><button onClick={() => setJoined((value) => !value)} className={`mt-4 w-full rounded-xl px-4 py-3 text-sm font-bold ${joined ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>{joined ? 'Joined · Click to leave' : 'Join this squad'}</button><div className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400"><Lightbulb className="h-3.5 w-3.5"/>No messages or personal data are sent in this prototype.</div></div></div>}
    <div className="mx-auto max-w-[1540px] px-5 pb-7 text-center text-[11px] text-slate-500">Semester Quest · Sample learning workspace</div>
  </>
}
