import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, BarChart3, CalendarDays, Check, Compass, Eye, FilePlus2, Menu, PanelLeftClose, PanelLeftOpen, Pencil, Send, Settings, Sparkles, Trash2, Users, X } from 'lucide-react'
import { ChapterLearningWorkspace } from '@/components/hud/ChapterLearningWorkspace'
import { INITIAL_SUBJECT_ISLANDS, advanceChapterMilestone, hasDemonstratedEvidence } from '@/data/archipelagoData'
import { authenticatedFetch, ensureAuthenticated } from '@/services/auth'
import { uploadDocument, type UploadResult, type UploadStage } from '@/services/documentUpload'
import { cleanCourseName, islandName, mergeCatalogCourses, type CatalogCourse } from '@/services/courseCatalog'
import { deleteCourse, renameCourse } from '@/services/courseManagement'
import { getGeminiProviderStatus, type GeminiProviderStatus } from '@/services/geminiProvider'
import { learnerInitials, readLearnerName, sanitizeLearnerName, saveLearnerName } from '@/services/personalisation'
import { useTimeGreeting } from '@/hooks/useTimeGreeting'
import { WelcomeScreen } from '@/components/onboarding/WelcomeScreen'
import { ProviderStatusPanel } from '@/components/hud/ProviderStatusPanel'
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

const ACTIVE_SUBJECT_KEY = 'semester-quest.active-subject'
const ACTIVE_CHAPTER_KEY = 'semester-quest.active-chapter'
// Built-in prototype islands are not database courses and cannot be renamed or deleted.
const BUILT_IN_SUBJECT_IDS = new Set<SubjectId>(['econometrics', 'microeconomics', 'macroeconomics', 'mathematics'])

function readStored(key: string): string | null {
  try { return window.localStorage.getItem(key) } catch { return null }
}

function writeStored(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch { /* Selection still works for this session when storage is unavailable. */ }
}

async function fetchCatalogCourses(): Promise<CatalogCourse[]> {
  const backendOrigin = import.meta.env.VITE_GEMINI_BACKEND_URL?.replace(/\/$/, '') ?? ''
  await ensureAuthenticated(backendOrigin)
  const response = await authenticatedFetch(`${backendOrigin}/api/catalog`)
  if (!response.ok) throw new Error(`Catalog request failed (HTTP ${response.status})`)
  const body = await response.json() as { semesters?: Array<{ courses: Array<{ id: string; name: string; chapters: CatalogCourse['chapters'] }> }> }
  return body.semesters?.flatMap((semester) => semester.courses.map((course) => ({ id: course.id, name: course.name, chapters: course.chapters ?? [] }))) ?? []
}

export function SemesterQuestApp() {
  const [islands, setIslands] = useState(INITIAL_SUBJECT_ISLANDS)
  const [page, setPage] = useState<Page>('home')
  const [subjectId, setSubjectId] = useState<SubjectId>(() => readStored(ACTIVE_SUBJECT_KEY) || 'econometrics')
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
  const [learnerName, setLearnerName] = useState(() => readLearnerName())
  const [hasEnteredName, setHasEnteredName] = useState(() => learnerName.length > 0)
  const [justOnboarded, setJustOnboarded] = useState(false)
  const [nameDraft, setNameDraft] = useState(learnerName)
  const [nameError, setNameError] = useState('')
  const [nameSaved, setNameSaved] = useState(false)
  const [providerStatus, setProviderStatus] = useState<GeminiProviderStatus | null>(null)
  const [semester, setSemester] = useState('Fall 2026')
  const [courseAction, setCourseAction] = useState<{ kind: 'rename' | 'delete'; courseId: string } | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [courseBusy, setCourseBusy] = useState(false)
  const [courseError, setCourseError] = useState('')
  const greeting = useTimeGreeting(learnerName)
  const initials = learnerInitials(learnerName)
  const all = useMemo(() => islands.flatMap((island) => island.chapters.map((chapter) => ({ island, chapter }))), [islands])
  const worldIslands = islands
  const activeSubject = islands.find((island) => island.id === subjectId) ?? islands[0]
  const selected = all.find(({ chapter }) => chapter.id === chapterId)
  const due = [...all].filter(({ chapter }) => chapter.state === 'fading' && /due now/i.test(chapter.nextReassessment)).sort((a, b) => b.chapter.revisionPriority - a.chapter.revisionPriority)
  const recommendation = due[0] ?? all.find(({ chapter }) => chapter.state === 'under_construction') ?? all[0]
  const count = (s: keyof typeof states) => all.filter(({ chapter }) => chapter.state === s).length
  const demonstrated = all.filter(({ chapter }) => hasDemonstratedEvidence(chapter))
  const mastery = Math.round(demonstrated.reduce((sum, { chapter }) => sum + ((chapter.recallScore ?? 0) + (chapter.explanationScore ?? 0) + (chapter.applicationScore ?? 0)) / ((chapter.recallScore !== null ? 1 : 0) + (chapter.explanationScore !== null ? 1 : 0) + (chapter.applicationScore !== null ? 1 : 0) || 1), 0) / (demonstrated.length || 1))
  const visibleIslands = page === 'subject' || (page === 'home' && isCompact) ? [activeSubject] : worldIslands

  useEffect(() => {
    let active = true
    void getGeminiProviderStatus().then((status) => { if (active) setProviderStatus(status) })
    return () => { active = false }
  }, [])
  useEffect(() => { setNameDraft(learnerName) }, [learnerName])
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
        const courses = await fetchCatalogCourses()
        if (cancelled) return
        const preview = mergeCatalogCourses(INITIAL_SUBJECT_ISLANDS, courses)
        setIslands((previous) => mergeCatalogCourses(previous, courses))
        // Restore the last opened subject and chapter after a refresh, but only
        // when they exist in the saved catalog for this learner.
        const storedChapter = readStored(ACTIVE_CHAPTER_KEY)
        const restored = storedChapter ? preview.flatMap((island) => island.chapters).find((chapter) => chapter.id === storedChapter) : undefined
        if (restored) {
          setSubjectId(restored.subjectId)
          setChapterId(restored.id)
          setPage('subject')
          setFocusTarget({ kind: 'building', subjectId: restored.subjectId, buildingId: restored.id })
          setFocusNonce((value) => value + 1)
          return
        }
        const storedSubject = readStored(ACTIVE_SUBJECT_KEY)
        if (storedSubject && preview.some((island) => island.id === storedSubject)) setSubjectId(storedSubject)
      } catch {
        // The static prototype world remains available when the optional catalog is unavailable.
      }
    }
    void hydrate()
    return () => { cancelled = true }
  }, [])
  const moveCamera = (target: CameraFocusTarget) => { setFocusTarget(target); setFocusNonce((value) => value + 1) }
  const openSubject = (id: SubjectId) => { setChapterId(null); setSubjectId(id); setPage('subject'); writeStored(ACTIVE_SUBJECT_KEY, id); writeStored(ACTIVE_CHAPTER_KEY, null); moveCamera({ kind: 'island', subjectId: id }) }
  const openObservatory = (id: SubjectId) => { setChapterId(null); setSubjectId(id); setPage('subject'); writeStored(ACTIVE_SUBJECT_KEY, id); writeStored(ACTIVE_CHAPTER_KEY, null); moveCamera({ kind: 'observatory', subjectId: id }) }
  const openChapter = (chapter: ChapterBuilding, mode: 'practice' | 'prove_it' = 'practice') => { setChapterId(chapter.id); setChapterMode(mode); setSubjectId(chapter.subjectId); writeStored(ACTIVE_SUBJECT_KEY, chapter.subjectId); writeStored(ACTIVE_CHAPTER_KEY, chapter.id); setRecentConversations((items) => items.includes(chapter.id) ? items : [chapter.id, ...items]); moveCamera({ kind: 'building', subjectId: chapter.subjectId, buildingId: chapter.id }) }
  const cycleSubject = (direction: number) => {
    const index = worldIslands.findIndex((island) => island.id === subjectId)
    const next = worldIslands[(index + direction + worldIslands.length) % worldIslands.length]
    setSubjectId(next.id)
    moveCamera({ kind: 'island', subjectId: next.id })
  }
  const milestone = (id: string, stage: 'recall' | 'teach_back' | 'application' | 'prove_it') => setIslands((prev) => prev.map((island) => ({ ...island, chapters: island.chapters.map((chapter) => chapter.id === id ? advanceChapterMilestone(chapter, stage) : chapter) })))
  const nav = (target: Page) => { setChapterId(null); writeStored(ACTIVE_CHAPTER_KEY, null); setPage(target); if (target === 'home') moveCamera({ kind: 'archipelago' }) }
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
if (!uploadPreview || uploadPreview.status !== 'ready' || !uploadPreview.chapters.length) {
  setUploadError('No generated chapters are available to create buildings.')
  return
}

const courseId = uploadPreview.courseId
const courseName = cleanCourseName(uploadedMaterial || 'Imported course')
const course: CatalogCourse = {
  id: courseId,
  name: courseName,
  chapters: uploadPreview.chapters,
}

setIslands((previous) => mergeCatalogCourses(previous, [course]))
    setSetupOpen(false)
    setUploadPreview(null)
    setUploadedMaterial('')
    uploadSelection.current = null
    openSubject(courseId)
  }
  const refreshSavedProgress = () => {
    void fetchCatalogCourses().then((courses) => setIslands((previous) => mergeCatalogCourses(previous, courses))).catch(() => {
      // The learning response remains saved; a later refresh restores the catalog.
    })
  }
  const startRename = (island: SubjectIsland) => {
    setCourseAction({ kind: 'rename', courseId: island.id })
    setRenameDraft(shortName(island.name))
    setCourseError('')
  }
  const submitRename = async () => {
    if (!courseAction || courseBusy) return
    const name = renameDraft.replace(/\s+/g, ' ').trim()
    if (!name) { setCourseError('Enter a course name first.'); return }
    setCourseBusy(true)
    setCourseError('')
    try {
      const saved = await renameCourse(courseAction.courseId, name)
      setIslands((previous) => previous.map((island) => island.id === saved.courseId ? { ...island, name: islandName(saved.name) } : island))
      setCourseAction(null)
      setRenameDraft('')
    } catch (error) {
      setCourseError(error instanceof Error ? error.message : 'The course could not be renamed.')
    } finally { setCourseBusy(false) }
  }
  const confirmDelete = async () => {
    if (!courseAction || courseBusy) return
    const id = courseAction.courseId
    setCourseBusy(true)
    setCourseError('')
    try {
      await deleteCourse(id)
      const deletedChapterIds = new Set(islands.find((island) => island.id === id)?.chapters.map((chapter) => chapter.id) ?? [])
      const remaining = islands.filter((island) => island.id !== id)
      setIslands(remaining)
      setRecentConversations((items) => items.filter((item) => !deletedChapterIds.has(item)))
      setChapterId(null)
      if (subjectId === id) {
        const next = remaining[0]
        if (next) {
          setSubjectId(next.id)
          writeStored(ACTIVE_SUBJECT_KEY, next.id)
        }
        writeStored(ACTIVE_CHAPTER_KEY, null)
        setPage('home')
        moveCamera({ kind: 'archipelago' })
      }
      setCourseAction(null)
    } catch (error) {
      setCourseError(error instanceof Error ? error.message : 'The course could not be deleted.')
    } finally { setCourseBusy(false) }
  }

  const completeWelcome = (value: string) => {
    const name = saveLearnerName(value)
    if (!name) return
    setLearnerName(name)
    setHasEnteredName(true)
    setJustOnboarded(true)
    setPage('home')
  }
  const submitNameEdit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleaned = sanitizeLearnerName(nameDraft)
    if (!cleaned) {
      setNameError('Enter a name first.')
      setNameSaved(false)
      return
    }
    const saved = saveLearnerName(cleaned)
    if (!saved) {
      setNameError('The name could not be saved in this browser.')
      setNameSaved(false)
      return
    }
    setLearnerName(saved)
    setNameDraft(saved)
    setNameError('')
    setNameSaved(true)
  }

  if (!hasEnteredName) return <WelcomeScreen onContinue={completeWelcome} />

  return <main className={`sq-app ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'} ${justOnboarded ? 'sq-app-enter' : ''}`} id="main-content">
    <aside className="sq-sidebar" aria-label="Semester Quest sidebar">
      <div className="sq-sidebar-top"><button className="brand" onClick={() => nav('home')}><span className="brand-mark"><svg viewBox="0 0 42 36" aria-hidden="true"><path d="M4 31V20A16 16 0 0 1 36 20V31"/><path d="M11 31V21A9 9 0 0 1 29 21V31"/><path d="M18 31V23A2 2 0 0 1 22 23V31"/></svg></span><span>Semester <b>Quest</b></span></button><button className="sidebar-toggle" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar"><PanelLeftClose size={18}/></button></div>
      <button className="new-island-button" onClick={() => setSetupOpen(true)}><FilePlus2 size={16}/> New Island / Subject <span>+</span></button>
      <div className="sidebar-section"><p className="sidebar-label">ISLANDS & SUBJECTS</p>{worldIslands.map((island) => <button className={`sidebar-item ${subjectId === island.id && page === 'subject' ? 'active' : ''}`} key={island.id} onClick={() => openSubject(island.id)}><span className="sidebar-island-dot" style={{ background: island.theme.accentPrimary }}/><span>{shortName(island.name)}</span><small>{island.chapters.length}</small></button>)}</div>
      <div className="sidebar-section"><p className="sidebar-label">RECENT CONVERSATIONS</p>{recentConversations.length === 0 ? <p className="sidebar-empty">No conversations yet. Open a building to start one.</p> : recentConversations.slice(0, 5).map((id) => <button className="sidebar-item conversation" key={id} onClick={() => { const item = all.find(({ chapter }) => chapter.id === id); if (item) openChapter(item.chapter) }}><span className="conversation-dot"/><span>{all.find(({ chapter }) => chapter.id === id)?.chapter.name ?? 'Tutor conversation'}</span></button>)}</div>
      <div className="sidebar-section"><p className="sidebar-label">RECENT ACTIVITY</p><p className="sidebar-activity"><b>{all.filter(({ chapter }) => chapter.lastAssessed.includes('Just now')).length}</b> learning updates this session</p><p className="sidebar-activity"><b>{all.filter(({ chapter }) => chapter.needsRevision).length}</b> buildings currently need revision</p></div>
      <button className="sidebar-profile" onClick={() => nav('settings')}><span>{initials}</span><span><b>{learnerName || 'Learner'}</b><small>{semester}</small></span><Settings size={15}/></button>
    </aside>
    {!sidebarOpen && <button className="sidebar-open-button" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar"><PanelLeftOpen size={18}/></button>}
    <div className="sq-main-column">
    <div className="sq-main-shell">
    <header className="sq-header"><button className="brand header-brand" onClick={() => nav('home')}><span className="brand-mark"><svg viewBox="0 0 42 36" aria-hidden="true"><path d="M4 31V20A16 16 0 0 1 36 20V31"/><path d="M11 31V21A9 9 0 0 1 29 21V31"/><path d="M18 31V23A2 2 0 0 1 22 23V31"/></svg></span><span>Semester <b>Quest</b></span></button><nav className="main-nav" aria-label="Main navigation">{([['home','Home'],['insights','Insights'],['settings','Settings']] as [Page,string][]).map(([id,label]) => <button key={id} className={page === id ? 'active' : ''} onClick={() => nav(id)}>{label}</button>)}</nav>{providerStatus?.configured ? <span className="gemini-badge" title="Real Gemini requests run on the server and are shown in the learning workspace."><Sparkles size={13}/> Powered by Gemini</span> : providerStatus ? <span className="gemini-badge gemini-badge-off" title={providerStatus.message ?? 'Gemini is not configured on the learning service.'}><Sparkles size={13}/> Gemini unavailable</span> : null}<button className="profile-chip" onClick={() => nav('settings')} aria-label={`Profile and settings${learnerName ? ` for ${learnerName}` : ''}`}>{initials}</button><button className="mobile-menu" onClick={() => nav(page === 'home' ? 'insights' : 'home')} aria-label="Navigate">{page === 'home' ? <Menu/> : <ArrowLeft/>}</button></header>
    <Suspense fallback={<div className="world-loading" role="status"><Compass size={18}/> Preparing your learning world…</div>}>
    <div className="page-wrap">
    {page === 'home' && <>
      <section className="home-greeting" aria-label="Personalised greeting">
        <div>
          <p className="eyebrow">YOUR LEARNING SPACE · {semester}</p>
          <h1>{greeting.headline}</h1>
          <p className="lead">{greeting.subline}</p>
        </div>
      </section>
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
      {!BUILT_IN_SUBJECT_IDS.has(activeSubject.id) && <section className="course-management-bar" aria-label="Course management">
        {courseError && !courseAction && <p role="alert" className="course-error">{courseError}</p>}
        {courseAction?.kind === 'rename' && courseAction.courseId === activeSubject.id ? <form className="course-rename-form" onSubmit={(event) => { event.preventDefault(); void submitRename() }}>
          <label htmlFor="sq-rename-course">Island name</label>
          <input id="sq-rename-course" value={renameDraft} maxLength={160} disabled={courseBusy} onChange={(event) => setRenameDraft(event.target.value)} />
          <button type="submit" className="primary-action" disabled={courseBusy || !renameDraft.trim()}>{courseBusy ? 'Saving…' : 'Save name'}</button>
          <button type="button" className="secondary-action" disabled={courseBusy} onClick={() => { setCourseAction(null); setCourseError('') }}>Cancel</button>
          {courseError && <p role="alert" className="course-error">{courseError}</p>}
        </form> : courseAction?.kind === 'delete' && courseAction.courseId === activeSubject.id ? <div className="course-delete-confirm" role="alertdialog" aria-label="Confirm island deletion">
          <p><b>Delete “{shortName(activeSubject.name)}” and its {activeSubject.chapters.length} chapter{activeSubject.chapters.length === 1 ? '' : 's'}?</b> This removes its buildings, learning sessions, saved evaluations and revision flags. Other islands are not changed. This cannot be undone.</p>
          {courseError && <p role="alert" className="course-error">{courseError}</p>}
          <div><button type="button" className="danger-action" disabled={courseBusy} onClick={() => void confirmDelete()}>{courseBusy ? 'Deleting…' : 'Confirm delete'}</button><button type="button" className="secondary-action" disabled={courseBusy} onClick={() => { setCourseAction(null); setCourseError('') }}>Keep island</button></div>
        </div> : <div className="course-management-actions"><span>Uploaded course · saved in your private workspace</span><button type="button" onClick={() => startRename(activeSubject)}><Pencil size={14}/> Rename island</button><button type="button" onClick={() => { setCourseAction({ kind: 'delete', courseId: activeSubject.id }); setCourseError('') }}><Trash2 size={14}/> Delete island</button></div>}
      </section>}
      <section className="subject-world-frame" aria-label={`${shortName(activeSubject.name)} interactive island`}><ArchipelagoCanvas islands={[activeSubject]} focusTarget={focusTarget.kind === 'archipelago' ? { kind: 'island', subjectId: activeSubject.id } : focusTarget} focusNonce={focusNonce} selectedBuildingId={chapterId} selectedObservatoryIslandId={focusTarget.kind === 'observatory' ? focusTarget.subjectId : null} spotlightOverrides={{}} stateFilter="all" motionPaused={motionPaused} onSelectIsland={openSubject} onSelectBuilding={(_, id) => { const chapter = activeSubject.chapters.find((entry) => entry.id === id); if (chapter) openChapter(chapter) }} onSelectObservatory={openObservatory} onBackgroundClick={() => {}} /></section>
      <section className="subject-observatory-row" id="observatory"><div className="observatory-title"><span className="observatory-symbol"><Eye/></span><div><p className="eyebrow">OBSERVATORY SPOTLIGHT</p><h2>What needs attention</h2><p>The telescope tracks the highest-priority chapter with demonstrated evidence.</p></div></div><div className="subject-observatory-stats"><span><b>{activeSubject.chapters.filter(c=>c.state==='fading').length}</b><small>Fading</small></span><span><b>{Math.round(activeSubject.chapters.reduce((sum,c)=>sum+(c.recallScore??0),0)/(activeSubject.chapters.filter(c=>c.recallScore!==null).length||1))}%</b><small>Mean recall</small></span><button className="text-action" onClick={() => nav('insights')}>Cross-course insights <ArrowRight size={14}/></button></div></section>
      <section className="chapter-directory"><div className="atlas-heading"><div><p className="eyebrow">CHAPTER DIRECTORY</p><h2>Choose a chapter to work on.</h2></div></div><div className="chapter-directory-list">{activeSubject.chapters.map((chapter)=><button key={chapter.id} onClick={()=>openChapter(chapter)}><i className={states[chapter.state].color}/><span><small>{chapter.shortCode}</small><b>{chapter.name}</b></span><em>{states[chapter.state].text}</em><ArrowRight size={15}/></button>)}</div></section>
    </>}
    {page === 'insights' && <><div className="page-title"><p className="eyebrow">LEARNING INTELLIGENCE</p><h1>Progress you can <em>prove.</em></h1><p className="lead">Learning outcomes and study habits are different signals. This view keeps them separate.</p></div><section className="insight-metrics"><article><span>Demonstrated mastery</span><b>{mastery}%</b><small>Mean score across available assessments</small></article><article><span>Chapters with evidence</span><b>{demonstrated.length}<small> / {all.length}</small></b><small>At least one assessed learning signal</small></article><article><span>Source-free checks due</span><b>{due.length}</b><small>Fading chapters selected for unassisted recall</small></article></section><div className="insights-layout"><section className="insight-panel"><div className="section-line"><div><p className="eyebrow">CROSS-COURSE LEARNING INTELLIGENCE</p><h2>Subject progress</h2></div><BarChart3 size={18}/></div>{worldIslands.map(island=>{const solid=island.chapters.filter(c=>c.state==='solid').length;return <button className="progress-row" key={island.id} onClick={()=>openSubject(island.id)}><span><b>{shortName(island.name)}</b><small>{solid} solid · {island.chapters.filter(c=>c.state==='fading').length} fading · {island.chapters.filter(c=>c.state==='under_construction').length} building · {island.chapters.filter(c=>c.state==='dashed_ghost').length} ghost</small></span><span className="progress-track"><i style={{width:`${solid/island.chapters.length*100}%`}}/></span><ArrowRight size={15}/></button>})}<div className="state-counts">{Object.entries(states).map(([key,s])=><div key={key}><i className={s.color}/><b>{count(key as keyof typeof states)}</b><span>{s.title}</span></div>)}</div></section><section className="insight-panel retention-panel"><p className="eyebrow">ACTUAL LEARNING</p><h2>Retention signals</h2><p>Results from delayed, unassisted checks stay distinct from practice-only activity.</p><div className="retention-empty"><CalendarDays size={18}/><b>No delayed checks recorded yet</b><span>The demonstration data does not include source-free retest history.</span></div><div className="pilot-callout"><b>Proposed pilot targets</b><p>Day-14 unassisted recall, accuracy on new problems, hint-assisted vs unassisted transfer, and one-month post-exam retest. These are evaluation measures, not achieved results.</p></div></section></div><section className="harvest-panel"><div><p className="eyebrow">EXAM HARVEST</p><h2>A semester overview before finals.</h2><p>Review weak chapters, repeated mistakes, and demonstrated mastery across courses.</p></div><button className="primary-action" onClick={()=>{const item=due[0]??all[0];openChapter(item.chapter)}}>Review top priority <ArrowRight size={15}/></button></section><div className="product-boundary"><b>Product boundary</b><span>Standalone Gemini Notebook is the proposed semester-long mastery and reporting home. Gemini app remains the quick-answer and general assistance environment. Neither integration is connected in this prototype.</span></div></>}
    {page === 'squad' && <><div className="page-title"><p className="eyebrow">SQUAD CHECK · PEER LEARNING</p><h1>Think it through <em>together.</em></h1><p className="lead">A local prototype space for chapter-specific discussion and peer explanation. No messages leave this browser.</p></div><section className="squad-layout"><aside className="squad-sidebar"><span className="squad-icon"><Users/></span><p className="eyebrow">YOUR STUDY GROUP</p><h2>Semester study circle</h2><p>Small group · Econometrics & macroeconomics</p><div className="squad-demo-status"><Users size={14}/> Local-only demonstration group</div><button className="secondary-action" onClick={()=>setJoined(v=>!v)}>{joined?'Leave local group':'Join local group'}</button><div className="task-box"><b>Current edge case</b><p>When could a fiscal expansion fail to raise output as much as a simple multiplier model predicts?</p><span>Share an explanation with one assumption.</span></div></aside><section className="discussion-panel"><div className="discussion-head"><div><p className="eyebrow">CHAPTER DISCUSSION</p><h2>Fiscal Multipliers</h2></div><span className="local-tag">LOCAL DEMO</span></div><div className="posts">{posts.map((post,i)=><article className="post" key={`${post}-${i}`}><span className="post-avatar">{i===0?'SQ':initials}</span><div><b>{i===0?'Sample challenge':'Your explanation'} <small>· local demo</small></b><p>{post}</p>{i===0&&<button className="text-action" onClick={()=>openChapter(all.find(x=>x.chapter.name==='Fiscal Multipliers')?.chapter??all[0].chapter)}>Open chapter <ArrowRight size={14}/></button>}</div></article>)}</div><form className="composer" onSubmit={e=>{e.preventDefault();if(squadText.trim()){setPosts(p=>[...p,squadText.trim()]);setSquadText('')}}}><label htmlFor="squad-response">Your reasoning</label><textarea id="squad-response" value={squadText} onChange={e=>setSquadText(e.target.value)} placeholder="State your reasoning and name an assumption…"/><button className="primary-action" disabled={!squadText.trim()}>Share explanation <Send size={14}/></button><small>Prototype discussion is stored in memory for this session only. Shared assessments and moderation are not connected.</small></form></section></section></>}
    {page === 'settings' && <><div className="page-title"><p className="eyebrow">YOUR LEARNING SPACE</p><h1>Settings & <em>preferences.</em></h1><p className="lead">Set up the semester workspace and choose how it supports your study routine.</p></div><div className="settings-layout"><section className="settings-panel"><p className="eyebrow">PROFILE & SEMESTER</p><h2>Learning profile</h2><form className="name-settings-form" onSubmit={submitNameEdit} noValidate><label className="field-label" htmlFor="sq-display-name">Display name</label><div className="name-settings-row"><input id="sq-display-name" value={nameDraft} maxLength={80} autoComplete="given-name" onChange={e=>{setNameDraft(e.target.value);setNameSaved(false);setNameError('')}}/><button type="submit" disabled={!sanitizeLearnerName(nameDraft)}>Save name</button></div>{nameError&&<p role="alert" className="name-settings-message error">{nameError}</p>}{nameSaved&&<p role="status" className="name-settings-message">Name saved in this browser.</p>}</form><label className="field-label">Semester label<input value={semester} onChange={e=>setSemester(e.target.value)}/></label><label className="field-label">Subjects & chapters<span className="field-note">{worldIslands.map(i=>shortName(i.name)).join(' · ')} · {all.length} chapter records</span></label></section><section className="settings-panel"><p className="eyebrow">STUDY PREFERENCES</p><h2>Reminders & access</h2><div className="setting-row"><span><b>Weekly Cue</b><small>Show a short source-free recall prompt each week.</small></span><button className={`toggle ${cueEnabled?'on':''}`} onClick={()=>setCueEnabled(v=>!v)} aria-pressed={cueEnabled}><i/></button></div><div className="setting-row"><span><b>Browser notifications</b><small>Notification delivery is not configured in this prototype.</small></span><span className="system-label">Not connected</span></div><div className="setting-row"><span><b>Reduce world motion</b><small>Pause floating islands and telescope movement.</small></span><button className={`toggle ${motionPaused?'on':''}`} onClick={()=>setMotionPaused(v=>!v)} aria-pressed={motionPaused}><i/></button></div></section><section className="settings-panel provider-panel"><p className="eyebrow">PROVIDER ARCHITECTURE</p><h2>Learning companion</h2><p>The live learning workspace uses the server-side Gemini provider. Completion, foundational understanding and mastery are saved separately from provider feedback.</p><ProviderStatusPanel status={providerStatus} /><div className="provider-capabilities">Concept explanations · Progressive hints · Follow-up questions · Teach-back evaluation · Application prompts · Reasoning feedback · Learning summaries</div></section></div></>}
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
        {uploadingMaterial && <p role="status" className="setup-copy setup-gemini-status"><Sparkles size={14} className="animate-pulse"/> {uploadStage || 'Gemini is generating chapters from the extracted pages…'}</p>}
        {uploadError && <p role="alert" className="setup-copy">{uploadError}</p>}
        {uploadPreview && <div className="detected-chapters">
          <b>Gemini analysed this PDF · upload and generation saved · {uploadPreview.chapters.length} chapter records</b>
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
    {selected && <ChapterLearningWorkspace key={`${selected.chapter.id}-${chapterMode}`} chapter={selected.chapter} island={selected.island} mode={chapterMode} onClose={()=>{setChapterId(null);writeStored(ACTIVE_CHAPTER_KEY,null);moveCamera(page==='home'&&!isCompact?{kind:'archipelago'}:{kind:'island',subjectId:selected.island.id})}} onMilestoneCompleted={milestone} onProgressSaved={refreshSavedProgress}/>}
  </main>
}
