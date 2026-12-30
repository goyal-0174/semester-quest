import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BarChart3, CalendarDays, Check, Compass, Eye, FilePlus2, Menu, PanelLeftClose, PanelLeftOpen, Send, Settings, Users, X } from 'lucide-react'
import { ChapterLearningWorkspace } from '@/components/hud/ChapterLearningWorkspace'
import { INITIAL_SUBJECT_ISLANDS, advanceChapterMilestone, hasDemonstratedEvidence } from '@/data/archipelagoData'
import { authenticatedFetch, ensureAuthenticated } from '@/services/auth'
import { uploadDocument, type UploadResult, type UploadStage } from '@/services/documentUpload'
import type { CameraFocusTarget, ChapterBuilding, SubjectId, SubjectIsland } from '@/types/archipelago'

type Page = 'home' | 'subject' | 'insights' | 'squad' | 'settings'
const ArchipelagoCanvas = lazy(() => import('@/components/scene/ArchipelagoCanvas').then((module) => ({ default: module.ArchipelagoCanvas })))
const shortName = (name: string) => name.replace(/ Island$/, '')
const states = {
  dashed_ghost: { title: 'Ghost', text: 'Not yet studied', color: 'ghost' },
  under_construction: { title: 'Building', text: 'Currently learning', color: 'building' },
  fading: { title: 'Fading', text: 'Revision due', color: 'fading' },
  solid: { title: 'Solid', text: 'Demonstrated and retained', color: 'solid' },
} as const

type CatalogChapter = {
  id: string
  title: string
  summary: string
  order: number
  building?: { architecture: string | null; localPosition: [number, number, number]; state: string | null; stage: number; revisionPriority: number; needsRevision: boolean; recommendedActivity: string }
  progress?: { recallScore: number | null; teachBackScore: number | null; applicationScore: number | null; openRevision: { reason: string; priority: number } | null }
}

const SUBJECT_ASSIGNMENTS = 'semester-quest.chapter-subjects'
function chapterSubjects(): Record<string, SubjectId> {
  try { return JSON.parse(localStorage.getItem(SUBJECT_ASSIGNMENTS) ?? '{}') as Record<string, SubjectId> } catch { return {} }
}

async function fetchCatalogChapters(): Promise<CatalogChapter[]> {
  const backendOrigin = import.meta.env.VITE_GEMINI_BACKEND_URL?.replace(/\/$/, '') ?? ''
  await ensureAuthenticated(backendOrigin)
  const response = await authenticatedFetch(`${backendOrigin}/api/catalog`)
  if (!response.ok) throw new Error(`Catalog request failed (HTTP ${response.status})`)
  const body = await response.json() as { semesters?: Array<{ courses: Array<{ chapters: CatalogChapter[] }> }> }
  return body.semesters?.flatMap((semester) => semester.courses.flatMap((course) => course.chapters)) ?? []
}

function mergeCatalog(previous: SubjectIsland[], chapters: CatalogChapter[]): SubjectIsland[] {
  const assignments = chapterSubjects()
  const byId = new Map(chapters.map((chapter) => [chapter.id, chapter]))
  const existing = new Set(previous.flatMap((island) => island.chapters.map((chapter) => chapter.id)))
  return previous.map((island) => {
    const updated = island.chapters.map((chapter, index) => {
      const saved = byId.get(chapter.id)
      return saved ? catalogChapterToBuilding(saved, island.id, index) : chapter
    })
    const added = chapters.filter((chapter) => !existing.has(chapter.id) && (assignments[chapter.id] ?? 'econometrics') === island.id)
      .map((chapter, index) => catalogChapterToBuilding(chapter, island.id, updated.length + index))
    return { ...island, chapters: [...updated, ...added] }
  })
}

function catalogChapterToBuilding(chapter: CatalogChapter, subjectId: SubjectId, index: number): ChapterBuilding {
  const architectures = ['library', 'laboratory', 'research_center', 'spire_tower', 'modern_glass'] as const
  const architecture = architectures.includes(chapter.building?.architecture as typeof architectures[number]) ? chapter.building!.architecture as typeof architectures[number] : architectures[index % architectures.length]
  const states = ['solid', 'fading', 'dashed_ghost', 'under_construction'] as const
  const state = states.includes(chapter.building?.state as typeof states[number]) ? chapter.building!.state as typeof states[number] : 'dashed_ghost'
  const stage = Math.max(0, Math.min(5, Math.round(chapter.building?.stage ?? 0))) as 0 | 1 | 2 | 3 | 4 | 5
  return {
    id: chapter.id, subjectId, name: chapter.title, shortCode: `G${String(index + 1).padStart(2, '0')}`, topicSummary: chapter.summary,
    state, stage, architecture, localPosition: chapter.building?.localPosition ?? [((index % 5) - 2) * 2.4, 0, Math.floor(index / 5) * 2.4], rotationY: 0,
    recallScore: chapter.progress?.recallScore ?? null, explanationScore: chapter.progress?.teachBackScore ?? null, applicationScore: chapter.progress?.applicationScore ?? null,
    lastAssessed: chapter.progress?.recallScore !== null && chapter.progress?.recallScore !== undefined ? 'Persisted evidence' : 'Not yet assessed',
    nextReassessment: chapter.progress?.openRevision ? 'Revision due now' : 'After first learning session', attentionReason: chapter.progress?.openRevision?.reason ?? 'Persisted chapter', repeatedMistakes: [],
    recommendedActivity: chapter.building?.recommendedActivity ?? 'Start with source-free recall.', revisionPriority: chapter.progress?.openRevision?.priority ?? chapter.building?.revisionPriority ?? 0,
    needsRevision: Boolean(chapter.progress?.openRevision) || chapter.building?.needsRevision === true,
    learningPrompt: { recallPrompt: `What do you already know about ${chapter.title}?`, recallHint: 'Begin without looking at the source.', teachBackPrompt: `Explain ${chapter.title} in your own words.`, applicationPrompt: `Apply the main idea from ${chapter.title} to a new example.`, expectedKeywords: [] },
  }
}

export function SemesterQuestApp() {
  const [islands, setIslands] = useState(INITIAL_SUBJECT_ISLANDS)
  const [page, setPage] = useState<Page>('home')
  const [subjectId, setSubjectId] = useState<SubjectId>('econometrics')
  const [chapterId, setChapterId] = useState<string | null>(null)
  const [chapterMode, setChapterMode] = useState<'practice' | 'prove_it'>('practice')
  const [focusTarget, setFocusTarget] = useState<CameraFocusTarget>({ kind: 'archipelago' })
  const [focusNonce, setFocusNonce] = useState(0)
  const [motionPaused, setMotionPaused] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [isCompact, setIsCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [recentConversations, setRecentConversations] = useState<string[]>([])
  const [setupOpen, setSetupOpen] = useState(false)
  const [uploadingMaterial, setUploadingMaterial] = useState(false)
  const [uploadStage, setUploadStage] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [uploadedMaterial, setUploadedMaterial] = useState('')
  const [uploadPreview, setUploadPreview] = useState<UploadResult | null>(null)
  const uploadSelection = useRef<{ file: File; key: string } | null>(null)
  const [squadText, setSquadText] = useState('')
  const [posts, setPosts] = useState<string[]>(['In an AD–AS shock, which assumption makes the short run differ from the long run?'])
  const [joined, setJoined] = useState(true)
  const [cueEnabled, setCueEnabled] = useState(true)
  const [profileName, setProfileName] = useState('Vani Goyal')
  const [semester, setSemester] = useState('Fall 2026')
  const all = useMemo(() => islands.flatMap((island) => island.chapters.map((chapter) => ({ island, chapter }))), [islands])
  const worldIslands = useMemo(() => (['econometrics', 'microeconomics', 'mathematics', 'macroeconomics'] as const).map((id) => islands.find((island) => island.id === id)!).filter((island): island is SubjectIsland => Boolean(island)), [islands])
  const activeSubject = islands.find((island) => island.id === subjectId)!
  const selected = all.find(({ chapter }) => chapter.id === chapterId)
  const due = [...all].filter(({ chapter }) => chapter.state === 'fading' && /due now/i.test(chapter.nextReassessment)).sort((a, b) => b.chapter.revisionPriority - a.chapter.revisionPriority)
  const recommendation = due[0] ?? all.find(({ chapter }) => chapter.state === 'under_construction') ?? all[0]
  const count = (s: keyof typeof states) => all.filter(({ chapter }) => chapter.state === s).length
  const demonstrated = all.filter(({ chapter }) => hasDemonstratedEvidence(chapter))
  const mastery = Math.round(demonstrated.reduce((sum, { chapter }) => sum + ((chapter.recallScore ?? 0) + (chapter.explanationScore ?? 0) + (chapter.applicationScore ?? 0)) / ((chapter.recallScore !== null ? 1 : 0) + (chapter.explanationScore !== null ? 1 : 0) + (chapter.applicationScore !== null ? 1 : 0) || 1), 0) / (demonstrated.length || 1))
  const visibleIslands = page === 'subject' || (page === 'home' && isCompact) ? [activeSubject] : worldIslands

  useEffect(() => {
    const media = window.matchMedia('(max-width: 720px)')
    const sync = () => setIsCompact(media.matches)
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  useEffect(() => {
    let cancelled = false
    const hydrate = async () => {
      try {
        const chapters = await fetchCatalogChapters()
        if (cancelled) return
        setIslands((previous) => mergeCatalog(previous, chapters))
      } catch {
        // The static prototype world remains available when the optional catalog is unavailable.
      }
    }
    void hydrate()
    return () => { cancelled = true }
  }, [])
  const moveCamera = (target: CameraFocusTarget) => { setFocusTarget(target); setFocusNonce((value) => value + 1) }
  const openSubject = (id: SubjectId) => { setChapterId(null); setSubjectId(id); setPage('subject'); moveCamera({ kind: 'island', subjectId: id }) }
  const openObservatory = (id: SubjectId) => { setChapterId(null); setSubjectId(id); setPage('subject'); moveCamera({ kind: 'observatory', subjectId: id }) }
  const openChapter = (chapter: ChapterBuilding, mode: 'practice' | 'prove_it' = 'practice') => { setChapterId(chapter.id); setChapterMode(mode); setSubjectId(chapter.subjectId); setRecentConversations((items) => items.includes(chapter.id) ? items : [chapter.id, ...items]); moveCamera({ kind: 'building', subjectId: chapter.subjectId, buildingId: chapter.id }) }
  const cycleSubject = (direction: number) => {
    const index = worldIslands.findIndex((island) => island.id === subjectId)
    const next = worldIslands[(index + direction + worldIslands.length) % worldIslands.length]
    setSubjectId(next.id)
    moveCamera({ kind: 'island', subjectId: next.id })
  }
  const milestone = (id: string, stage: 'recall' | 'teach_back' | 'application' | 'prove_it') => setIslands((prev) => prev.map((island) => ({ ...island, chapters: island.chapters.map((chapter) => chapter.id === id ? advanceChapterMilestone(chapter, stage) : chapter) })))
  const nav = (target: Page) => { setChapterId(null); setPage(target); if (target === 'home') moveCamera({ kind: 'archipelago' }) }
  const uploadStageText = (stage: UploadStage, detail?: string) => {
    if (detail) return detail
    if (stage === 'authenticating') return 'Checking your guest session…'
    if (stage === 'uploading') return 'Uploading the PDF and extracting its pages…'
    if (stage === 'checking') return 'Connection interrupted. Checking whether the upload was saved…'
    return 'Gemini is generating chapters from the extracted pages…'
  }
  const runMaterialUpload = async (file: File, key: string) => {
    setUploadingMaterial(true)
    setUploadError('')
    setUploadPreview(null)
    setUploadStage('Preparing upload…')
    try {
      const result = await uploadDocument(file, semester, key, { onStage: (stage, detail) => setUploadStage(uploadStageText(stage, detail)) })
      setUploadPreview(result)
      setUploadStage('')
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'The PDF could not be processed.')
      setUploadStage('')
    } finally {
      setUploadingMaterial(false)
    }
  }

  const handleMaterialUpload = (file: File) => {
    setUploadError('')
    setUploadPreview(null)
    setUploadStage('')
    uploadSelection.current = null
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setUploadError('Only PDF files are supported for this release.')
      setUploadedMaterial('')
      return
    }
    const key = crypto.randomUUID()
    uploadSelection.current = { file, key }
    setUploadedMaterial(file.name)
    void runMaterialUpload(file, key)
  }

  const createBuildings = () => {
    if (!uploadPreview || uploadPreview.status !== 'ready') return
    const generated = uploadPreview.chapters.map((chapter, index) => catalogChapterToBuilding(chapter, subjectId, index))
    try {
      const assignments = chapterSubjects()
      generated.forEach((chapter) => { assignments[chapter.id] = subjectId })
      localStorage.setItem(SUBJECT_ASSIGNMENTS, JSON.stringify(assignments))
    } catch { /* The catalog still restores to the default subject when storage is unavailable. */ }
    setIslands((previous) => previous.map((island) => {
      if (island.id !== subjectId) return island
      const existing = new Set(island.chapters.map((chapter) => chapter.id))
      return { ...island, chapters: [...island.chapters, ...generated.filter((chapter) => !existing.has(chapter.id))] }
    }))
    setSetupOpen(false)
    setUploadPreview(null)
    setUploadedMaterial('')
    uploadSelection.current = null
    openSubject(subjectId)
  }
  const refreshSavedProgress = () => {
    void fetchCatalogChapters().then((chapters) => setIslands((previous) => mergeCatalog(previous, chapters))).catch(() => {
      // The learning response remains saved; a later refresh restores the catalog.
    })
  }

  return <main className={`sq-app ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`} id="main-content">
    <aside className="sq-sidebar" aria-label="Semester Quest sidebar">
      <div className="sq-sidebar-top"><button className="brand" onClick={() => nav('home')}><span className="brand-mark"><svg viewBox="0 0 42 36" aria-hidden="true"><path d="M4 31V20A16 16 0 0 1 36 20V31"/><path d="M11 31V21A9 9 0 0 1 29 21V31"/><path d="M18 31V23A2 2 0 0 1 22 23V31"/></svg></span><span>Semester <b>Quest</b></span></button><button className="sidebar-toggle" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar"><PanelLeftClose size={18}/></button></div>
      <button className="new-island-button" onClick={() => setSetupOpen(true)}><FilePlus2 size={16}/> New Island / Subject <span>+</span></button>
      <div className="sidebar-section"><p className="sidebar-label">ISLANDS & SUBJECTS</p>{worldIslands.map((island) => <button className={`sidebar-item ${subjectId === island.id && page === 'subject' ? 'active' : ''}`} key={island.id} onClick={() => openSubject(island.id)}><span className="sidebar-island-dot" style={{ background: island.theme.accentPrimary }}/><span>{shortName(island.name)}</span><small>{island.chapters.length}</small></button>)}</div>
      <div className="sidebar-section"><p className="sidebar-label">RECENT CONVERSATIONS</p>{recentConversations.length === 0 ? <p className="sidebar-empty">No conversations yet. Open a building to start one.</p> : recentConversations.slice(0, 5).map((id) => <button className="sidebar-item conversation" key={id} onClick={() => { const item = all.find(({ chapter }) => chapter.id === id); if (item) openChapter(item.chapter) }}><span className="conversation-dot"/><span>{all.find(({ chapter }) => chapter.id === id)?.chapter.name ?? 'Tutor conversation'}</span></button>)}</div>
      <div className="sidebar-section"><p className="sidebar-label">RECENT ACTIVITY</p><p className="sidebar-activity"><b>{all.filter(({ chapter }) => chapter.lastAssessed.includes('Just now')).length}</b> learning updates this session</p><p className="sidebar-activity"><b>{all.filter(({ chapter }) => chapter.needsRevision).length}</b> buildings currently need revision</p></div>
      <button className="sidebar-profile" onClick={() => nav('settings')}><span>VG</span><span><b>{profileName}</b><small>{semester}</small></span><Settings size={15}/></button>
    </aside>
    {!sidebarOpen && <button className="sidebar-open-button" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar"><PanelLeftOpen size={18}/></button>}
    <div className="sq-main-column">
    <div className="sq-main-shell">
    <header className="sq-header"><button className="brand header-brand" onClick={() => nav('home')}><span className="brand-mark"><svg viewBox="0 0 42 36" aria-hidden="true"><path d="M4 31V20A16 16 0 0 1 36 20V31"/><path d="M11 31V21A9 9 0 0 1 29 21V31"/><path d="M18 31V23A2 2 0 0 1 22 23V31"/></svg></span><span>Semester <b>Quest</b></span></button><nav className="main-nav" aria-label="Main navigation">{([['home','Home'],['insights','Insights'],['settings','Settings']] as [Page,string][]).map(([id,label]) => <button key={id} className={page === id ? 'active' : ''} onClick={() => nav(id)}>{label}</button>)}</nav><button className="profile-chip" onClick={() => nav('settings')} aria-label="Profile and settings">VG</button><button className="mobile-menu" onClick={() => nav(page === 'home' ? 'insights' : 'home')} aria-label="Navigate">{page === 'home' ? <Menu/> : <ArrowLeft/>}</button></header>
    <Suspense fallback={<div className="world-loading" role="status"><Compass size={18}/> Preparing your learning world…</div>}>
    <div className="page-wrap">
    {page === 'home' && <>
      <section className="world-frame" aria-label="Interactive semester archipelago">
        <ArchipelagoCanvas islands={visibleIslands} focusTarget={focusTarget} focusNonce={focusNonce} selectedBuildingId={chapterId} selectedObservatoryIslandId={focusTarget.kind === 'observatory' ? focusTarget.subjectId : null} spotlightOverrides={{}} stateFilter="all" motionPaused={motionPaused} onSelectIsland={openSubject} onSelectBuilding={(_, id) => { const chapter = all.find(({ chapter }) => chapter.id === id)?.chapter; if (chapter) openChapter(chapter) }} onSelectObservatory={openObservatory} onBackgroundClick={() => {}} />
        {isCompact && <div className="mobile-island-switch"><button onClick={() => cycleSubject(-1)} aria-label="Previous subject"><ArrowLeft size={16}/></button><b>{shortName(activeSubject.name)}</b><span>{worldIslands.findIndex((island) => island.id === activeSubject.id) + 1} / {worldIslands.length}</span><button onClick={() => cycleSubject(1)} aria-label="Next subject"><ArrowRight size={16}/></button></div>}
      </section>
      <section className="home-bottom" aria-label="Semester overview and quick actions">
        <article className="home-panel progress-panel">
          <div className="home-panel-heading"><div><p className="eyebrow">LEARNING PROGRESS</p><h2>{mastery}% <small>demonstrated mastery</small></h2></div><BarChart3 size={18}/></div>
          <div className="progress-stack" aria-label={`${count('solid')} solid, ${count('fading')} fading, ${count('under_construction')} under construction, ${count('dashed_ghost')} ghost chapters`}><i className="solid" style={{width:`${Math.max(3,count('solid')/all.length*100)}%`}}/><i className="fading" style={{width:`${Math.max(3,count('fading')/all.length*100)}%`}}/><i className="building" style={{width:`${Math.max(3,count('under_construction')/all.length*100)}%`}}/><i className="ghost" style={{width:`${Math.max(3,count('dashed_ghost')/all.length*100)}%`}}/></div>
          <div className="progress-key"><span><i className="solid"/>Solid {count('solid')}</span><span><i className="fading"/>Fading {count('fading')}</span><span><i className="building"/>Building {count('under_construction')}</span><span><i className="ghost"/>Ghost {count('dashed_ghost')}</span></div>
          <div className="subject-progress-list">{worldIslands.map((island) => { const solid = island.chapters.filter((chapter) => chapter.state === 'solid').length; return <button key={island.id} onClick={() => openSubject(island.id)}><span>{shortName(island.name)}</span><i><b style={{width:`${solid/island.chapters.length*100}%`}}/></i><small>{solid}/{island.chapters.length}</small></button> })}</div>
        </article>
        <article className="home-panel suggested-panel">
          <div className="home-panel-heading"><div><p className="eyebrow">SUGGESTED PRACTICE</p><h2>{recommendation.chapter.name}</h2></div><Compass size={18}/></div>
          <p className="suggested-subject">{shortName(recommendation.island.name)} · {recommendation.chapter.recommendedActivity}</p>
          <p className="suggested-note">{due.length ? 'This chapter has demonstrated evidence and is due for retrieval.' : 'Begin with a source-free recall attempt. Hints unlock after your first response.'}</p>
          <button className="primary-action" onClick={() => openChapter(recommendation.chapter)}>Start <ArrowRight size={15}/></button>
        </article>
        <article className="home-panel quick-actions-panel">
          <div className="home-panel-heading"><div><p className="eyebrow">QUICK ACTIONS</p><h2>Keep moving</h2></div><ArrowRight size={18}/></div>
          <button onClick={() => openChapter(recommendation.chapter)}><span className="action-icon"><Compass size={15}/></span><span><b>Continue learning</b><small>{recommendation.chapter.name}</small></span><ArrowRight size={14}/></button>
          <button onClick={() => due[0] && openChapter(due[0].chapter, 'prove_it')} disabled={!due.length}><span className="action-icon gold"><Check size={15}/></span><span><b>Prove It</b><small>{due.length ? due[0].chapter.name : 'No delayed check due'}</small></span><ArrowRight size={14}/></button>
          <button onClick={() => nav('insights')}><span className="action-icon blue"><BarChart3 size={15}/></span><span><b>Learning insights</b><small>Review across subjects</small></span><ArrowRight size={14}/></button>
          <button onClick={() => nav('squad')}><span className="action-icon"><Users size={15}/></span><span><b>Squad Check</b><small>Open the local peer workspace</small></span><ArrowRight size={14}/></button>
        </article>
      </section>
      <section className="feature-rail" aria-label="Semester Quest learning journey">{[['01','Weekly Cue','A timely recall prompt'],['02','Earn the Help','Attempt before hints'],['03','Squad Check','Explain with peers'],['04','Prove It','Delayed, source-free check'],['05','Exam Harvest','See semester-wide gaps']].map(([n,title,desc],i)=><button key={title} disabled={i===3 && due.length===0} title={i===3 && due.length===0 ? 'No fading chapter is due for a source-free check yet.' : undefined} onClick={() => i===2 ? nav('squad') : i===4 ? nav('insights') : i===3 ? due[0] && openChapter(due[0].chapter, 'prove_it') : openChapter(recommendation.chapter)}><span>{n}</span><b>{title}</b><small>{desc}</small></button>)}</section>
      <p className="demo-note"><span/> Demonstration data · prototype learning records are illustrative, not observed student outcomes.</p>
    </>}
    {page === 'subject' && <>
      <button className="back-link" onClick={() => nav('home')}><ArrowLeft size={15}/> Return to the full semester</button>
      <section className="subject-world-heading"><div><p className="eyebrow">SUBJECT OBSERVATORY · {activeSubject.semesterLabel}</p><h1>{shortName(activeSubject.name)}</h1><p className="lead">{activeSubject.discipline}. Select any labelled building to practise that chapter.</p></div><div className="subject-metrics"><span><b>{activeSubject.chapters.length}</b> Chapters</span><span><b>{activeSubject.chapters.filter(c=>c.state==='solid').length}</b> Solid</span><span><b>{activeSubject.chapters.filter(c=>c.state==='fading').length}</b> To revisit</span></div></section>
      <section className="subject-world-frame" aria-label={`${shortName(activeSubject.name)} interactive island`}><ArchipelagoCanvas islands={[activeSubject]} focusTarget={focusTarget.kind === 'archipelago' ? { kind: 'island', subjectId: activeSubject.id } : focusTarget} focusNonce={focusNonce} selectedBuildingId={chapterId} selectedObservatoryIslandId={focusTarget.kind === 'observatory' ? focusTarget.subjectId : null} spotlightOverrides={{}} stateFilter="all" motionPaused={motionPaused} onSelectIsland={openSubject} onSelectBuilding={(_, id) => { const chapter = activeSubject.chapters.find((entry) => entry.id === id); if (chapter) openChapter(chapter) }} onSelectObservatory={openObservatory} onBackgroundClick={() => {}} /></section>
      <section className="subject-observatory-row" id="observatory"><div className="observatory-title"><span className="observatory-symbol"><Eye/></span><div><p className="eyebrow">OBSERVATORY SPOTLIGHT</p><h2>What needs attention</h2><p>The telescope tracks the highest-priority chapter with demonstrated evidence.</p></div></div><div className="subject-observatory-stats"><span><b>{activeSubject.chapters.filter(c=>c.state==='fading').length}</b><small>Fading</small></span><span><b>{Math.round(activeSubject.chapters.reduce((sum,c)=>sum+(c.recallScore??0),0)/(activeSubject.chapters.filter(c=>c.recallScore!==null).length||1))}%</b><small>Mean recall</small></span><button className="text-action" onClick={() => nav('insights')}>Cross-course insights <ArrowRight size={14}/></button></div></section>
      <section className="chapter-directory"><div className="atlas-heading"><div><p className="eyebrow">CHAPTER DIRECTORY</p><h2>Choose a chapter to work on.</h2></div></div><div className="chapter-directory-list">{activeSubject.chapters.map((chapter)=><button key={chapter.id} onClick={()=>openChapter(chapter)}><i className={states[chapter.state].color}/><span><small>{chapter.shortCode}</small><b>{chapter.name}</b></span><em>{states[chapter.state].text}</em><ArrowRight size={15}/></button>)}</div></section>
    </>}
    {page === 'insights' && <><div className="page-title"><p className="eyebrow">LEARNING INTELLIGENCE</p><h1>Progress you can <em>prove.</em></h1><p className="lead">Learning outcomes and study habits are different signals. This view keeps them separate.</p></div><section className="insight-metrics"><article><span>Demonstrated mastery</span><b>{mastery}%</b><small>Mean score across available assessments</small></article><article><span>Chapters with evidence</span><b>{demonstrated.length}<small> / {all.length}</small></b><small>At least one assessed learning signal</small></article><article><span>Source-free checks due</span><b>{due.length}</b><small>Fading chapters selected for unassisted recall</small></article></section><div className="insights-layout"><section className="insight-panel"><div className="section-line"><div><p className="eyebrow">CROSS-COURSE LEARNING INTELLIGENCE</p><h2>Subject progress</h2></div><BarChart3 size={18}/></div>{worldIslands.map(island=>{const solid=island.chapters.filter(c=>c.state==='solid').length;return <button className="progress-row" key={island.id} onClick={()=>openSubject(island.id)}><span><b>{shortName(island.name)}</b><small>{solid} solid · {island.chapters.filter(c=>c.state==='fading').length} fading · {island.chapters.filter(c=>c.state==='under_construction').length} building · {island.chapters.filter(c=>c.state==='dashed_ghost').length} ghost</small></span><span className="progress-track"><i style={{width:`${solid/island.chapters.length*100}%`}}/></span><ArrowRight size={15}/></button>})}<div className="state-counts">{Object.entries(states).map(([key,s])=><div key={key}><i className={s.color}/><b>{count(key as keyof typeof states)}</b><span>{s.title}</span></div>)}</div></section><section className="insight-panel retention-panel"><p className="eyebrow">ACTUAL LEARNING</p><h2>Retention signals</h2><p>Results from delayed, unassisted checks stay distinct from practice-only activity.</p><div className="retention-empty"><CalendarDays size={18}/><b>No delayed checks recorded yet</b><span>The demonstration data does not include source-free retest history.</span></div><div className="pilot-callout"><b>Proposed pilot targets</b><p>Day-14 unassisted recall, accuracy on new problems, hint-assisted vs unassisted transfer, and one-month post-exam retest. These are evaluation measures, not achieved results.</p></div></section></div><section className="harvest-panel"><div><p className="eyebrow">EXAM HARVEST</p><h2>A semester overview before finals.</h2><p>Review weak chapters, repeated mistakes, and demonstrated mastery across courses.</p></div><button className="primary-action" onClick={()=>{const item=due[0]??all[0];openChapter(item.chapter)}}>Review top priority <ArrowRight size={15}/></button></section><div className="product-boundary"><b>Product boundary</b><span>Standalone Gemini Notebook is the proposed semester-long mastery and reporting home. Gemini app remains the quick-answer and general assistance environment. Neither integration is connected in this prototype.</span></div></>}
    {page === 'squad' && <><div className="page-title"><p className="eyebrow">SQUAD CHECK · PEER LEARNING</p><h1>Think it through <em>together.</em></h1><p className="lead">A local prototype space for chapter-specific discussion and peer explanation. No messages leave this browser.</p></div><section className="squad-layout"><aside className="squad-sidebar"><span className="squad-icon"><Users/></span><p className="eyebrow">YOUR STUDY GROUP</p><h2>Semester study circle</h2><p>Small group · Econometrics & macroeconomics</p><div className="squad-demo-status"><Users size={14}/> Local-only demonstration group</div><button className="secondary-action" onClick={()=>setJoined(v=>!v)}>{joined?'Leave local group':'Join local group'}</button><div className="task-box"><b>Current edge case</b><p>When could a fiscal expansion fail to raise output as much as a simple multiplier model predicts?</p><span>Share an explanation with one assumption.</span></div></aside><section className="discussion-panel"><div className="discussion-head"><div><p className="eyebrow">CHAPTER DISCUSSION</p><h2>Fiscal Multipliers</h2></div><span className="local-tag">LOCAL DEMO</span></div><div className="posts">{posts.map((post,i)=><article className="post" key={`${post}-${i}`}><span className="post-avatar">{i===0?'SQ':'VG'}</span><div><b>{i===0?'Sample challenge':'Your explanation'} <small>· local demo</small></b><p>{post}</p>{i===0&&<button className="text-action" onClick={()=>openChapter(all.find(x=>x.chapter.name==='Fiscal Multipliers')?.chapter??all[0].chapter)}>Open chapter <ArrowRight size={14}/></button>}</div></article>)}</div><form className="composer" onSubmit={e=>{e.preventDefault();if(squadText.trim()){setPosts(p=>[...p,squadText.trim()]);setSquadText('')}}}><label htmlFor="squad-response">Your reasoning</label><textarea id="squad-response" value={squadText} onChange={e=>setSquadText(e.target.value)} placeholder="State your reasoning and name an assumption…"/><button className="primary-action" disabled={!squadText.trim()}>Share explanation <Send size={14}/></button><small>Prototype discussion is stored in memory for this session only. Shared assessments and moderation are not connected.</small></form></section></section></>}
    {page === 'settings' && <><div className="page-title"><p className="eyebrow">YOUR LEARNING SPACE</p><h1>Settings & <em>preferences.</em></h1><p className="lead">Set up the semester workspace and choose how it supports your study routine.</p></div><div className="settings-layout"><section className="settings-panel"><p className="eyebrow">PROFILE & SEMESTER</p><h2>Learning profile</h2><label className="field-label">Display name<input value={profileName} onChange={e=>setProfileName(e.target.value)}/></label><label className="field-label">Semester label<input value={semester} onChange={e=>setSemester(e.target.value)}/></label><label className="field-label">Subjects & chapters<span className="field-note">{worldIslands.map(i=>shortName(i.name)).join(' · ')} · {all.length} chapter records</span></label></section><section className="settings-panel"><p className="eyebrow">STUDY PREFERENCES</p><h2>Reminders & access</h2><div className="setting-row"><span><b>Weekly Cue</b><small>Show a short source-free recall prompt each week.</small></span><button className={`toggle ${cueEnabled?'on':''}`} onClick={()=>setCueEnabled(v=>!v)} aria-pressed={cueEnabled}><i/></button></div><div className="setting-row"><span><b>Browser notifications</b><small>Notification delivery is not configured in this prototype.</small></span><span className="system-label">Not connected</span></div><div className="setting-row"><span><b>Reduce world motion</b><small>Pause floating islands and telescope movement.</small></span><button className={`toggle ${motionPaused?'on':''}`} onClick={()=>setMotionPaused(v=>!v)} aria-pressed={motionPaused}><i/></button></div></section><section className="settings-panel provider-panel"><p className="eyebrow">PROVIDER ARCHITECTURE</p><h2>Learning companion</h2><p>MockLearningProvider gives local practice prompts and progressive hints. Assessment and knowledge-state updates remain separate from provider feedback.</p><div className="provider-status"><span className="status-dot"/> Mock provider active <span>Gemini adapter not connected</span></div><div className="provider-capabilities">Concept explanations · Progressive hints · Follow-up questions · Teach-back evaluation · Application prompts · Reasoning feedback · Learning summaries</div></section></div></>}
    </div>
    </Suspense>
    </div>
    {setupOpen && <section className="setup-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="setup-title">
      <div className="setup-modal">
        <button className="setup-close" disabled={uploadingMaterial} onClick={() => { setSetupOpen(false); setUploadPreview(null); setUploadedMaterial(''); setUploadError(''); uploadSelection.current = null }} aria-label="Close setup"><X size={18}/></button>
        <p className="eyebrow">NEW ISLAND / SUBJECT</p>
        <h2 id="setup-title">Turn a book into a learning island.</h2>
        <p className="setup-copy">Upload a PDF. The private Worker stores it, extracts readable pages, and asks Gemini to identify chapters from the actual content.</p>
        <label className="upload-drop"><FilePlus2 size={20}/><span>{uploadedMaterial || 'Choose a PDF study material'}</span>
          <input id="semester-quest-upload" type="file" accept="application/pdf,.pdf" disabled={uploadingMaterial} onChange={(event) => { const file = event.target.files?.[0]; if (file) handleMaterialUpload(file) }}/>
        </label>
        {uploadingMaterial && <p role="status" className="setup-copy">{uploadStage || 'Uploading, extracting pages and generating chapters with Gemini…'}</p>}
        {uploadError && <p role="alert" className="setup-copy">{uploadError}</p>}
        {uploadPreview && <div className="detected-chapters">
          <b>Upload and generation saved · {uploadPreview.chapters.length} chapter records</b>
          {uploadPreview.chapters.map((chapter, index) => <label key={chapter.id}><input type="checkbox" checked readOnly/> <span>{index + 1}. {chapter.title}</span></label>)}
          <p className="setup-copy">Create buildings to show these saved chapters on the Semester Map.</p>
        </div>}
        <div className="setup-actions">
          <button className="secondary-action" disabled={uploadingMaterial} onClick={() => { setSetupOpen(false); setUploadPreview(null); setUploadedMaterial(''); setUploadError(''); setUploadStage(''); uploadSelection.current = null }}>Cancel</button>
          {uploadError && uploadSelection.current && <button className="secondary-action" disabled={uploadingMaterial} onClick={() => { const selection = uploadSelection.current; if (selection) void runMaterialUpload(selection.file, selection.key) }}>Retry upload (same upload, no duplicates)</button>}
          <button className="primary-action" disabled={!uploadPreview || uploadingMaterial} onClick={createBuildings}>Create buildings <ArrowRight size={14}/></button>
        </div>
      </div>
    </section>}
    <footer className="sq-footer"><span>Semester Quest</span><span>Evidence before elevation.</span><button onClick={()=>nav('settings')}><Settings size={14}/> Preferences</button></footer>
    </div>
    {selected && <ChapterLearningWorkspace key={`${selected.chapter.id}-${chapterMode}`} chapter={selected.chapter} island={selected.island} mode={chapterMode} onClose={()=>{setChapterId(null);moveCamera(page==='home'&&!isCompact?{kind:'archipelago'}:{kind:'island',subjectId:selected.island.id})}} onMilestoneCompleted={milestone} onProgressSaved={refreshSavedProgress}/>}
  </main>
}
