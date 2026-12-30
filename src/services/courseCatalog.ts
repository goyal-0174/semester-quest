import type { ChapterBuilding, IslandThemePalette, SubjectId, SubjectIsland, Vec3 } from '../types/archipelago'

export type CatalogChapter = {
  id: string
  title: string
  summary: string
  order: number
  building?: { architecture: string | null; localPosition: [number, number, number]; state: string | null; stage: number; revisionPriority: number; needsRevision: boolean; recommendedActivity: string }
  progress?: {
    recallScore: number | null
    teachBackScore: number | null
    applicationScore: number | null
    openRevision: { reason: string; priority: number } | null
    completionStatus?: 'not_started' | 'in_progress' | 'completed'
    foundational?: boolean
    masteryStatus?: 'not_mastered' | 'needs_revision' | 'mastered'
    supportAttempts?: number
    checkpointPassed?: boolean
    nextAction?: 'continue' | 'revise' | 'basic_checkpoint'
    misconception?: string
  }
}

export type CatalogCourse = {
  id: string
  name: string
  chapters: CatalogChapter[]
}

const ARCHITECTURES = ['library', 'laboratory', 'research_center', 'spire_tower', 'modern_glass'] as const
const STATES = ['solid', 'fading', 'dashed_ghost', 'under_construction'] as const

/** Same naming rule the Worker uses for an uploaded course. */
export function cleanCourseName(filename: string): string {
  return filename.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Imported course'
}

export function islandName(courseName: string): string {
  const clean = courseName.replace(/\s+/g, ' ').trim().slice(0, 160) || 'Imported course'
  return / Island$/i.test(clean) ? clean : `${clean} Island`
}

export function catalogChapterToBuilding(chapter: CatalogChapter, subjectId: SubjectId, index: number): ChapterBuilding {
  const architecture = ARCHITECTURES.includes(chapter.building?.architecture as typeof ARCHITECTURES[number]) ? chapter.building!.architecture as typeof ARCHITECTURES[number] : ARCHITECTURES[index % ARCHITECTURES.length]
  const state = STATES.includes(chapter.building?.state as typeof STATES[number]) ? chapter.building!.state as typeof STATES[number] : 'dashed_ghost'
  const stage = Math.max(0, Math.min(5, Math.round(chapter.building?.stage ?? 0))) as 0 | 1 | 2 | 3 | 4 | 5
  return {
    id: chapter.id, subjectId, name: chapter.title, shortCode: `G${String(index + 1).padStart(2, '0')}`, topicSummary: chapter.summary,
    state, stage, architecture, localPosition: chapter.building?.localPosition ?? [((index % 5) - 2) * 2.4, 0, Math.floor(index / 5) * 2.4], rotationY: 0,
    recallScore: chapter.progress?.recallScore ?? null, explanationScore: chapter.progress?.teachBackScore ?? null, applicationScore: chapter.progress?.applicationScore ?? null,
    lastAssessed: chapter.progress?.recallScore !== null && chapter.progress?.recallScore !== undefined ? 'Persisted evidence' : 'Not yet assessed', nextReassessment: chapter.progress?.openRevision ? 'Revision due now' : 'After first learning session', attentionReason: chapter.progress?.openRevision?.reason ?? 'Persisted chapter', repeatedMistakes: [], recommendedActivity: chapter.building?.recommendedActivity ?? 'Start with source-free recall.', revisionPriority: chapter.progress?.openRevision?.priority ?? chapter.building?.revisionPriority ?? 0,
    needsRevision: Boolean(chapter.progress?.openRevision) || chapter.building?.needsRevision === true,
    completionStatus: chapter.progress?.completionStatus ?? 'not_started',
    foundational: chapter.progress?.foundational ?? false,
    masteryStatus: chapter.progress?.masteryStatus ?? 'not_mastered',
    supportAttempts: chapter.progress?.supportAttempts ?? 0,
    checkpointPassed: chapter.progress?.checkpointPassed ?? false,
    nextAction: chapter.progress?.nextAction ?? 'continue',
    misconception: chapter.progress?.misconception ?? '',
    learningPrompt: { recallPrompt: `What do you already know about ${chapter.title}?`, recallHint: 'Begin without looking at the source.', teachBackPrompt: `Explain ${chapter.title} in your own words.`, applicationPrompt: `Apply the main idea from ${chapter.title} to a new example.`, expectedKeywords: [] },
  }
}

const THEMES: IslandThemePalette[] = [
  { grassTop: '#718164', grassRim: '#53664E', cliffLight: '#8C8170', cliffDark: '#4B4842', waterTint: '#7899A0', waterFoam: '#DFE7E3', accentPrimary: '#61775E', accentSecondary: '#B9965F', flowerColors: ['#A8AA91', '#B7AA91', '#97A9A4'] },
  { grassTop: '#6B7D72', grassRim: '#4E6258', cliffLight: '#827B70', cliffDark: '#454844', waterTint: '#6E909E', waterFoam: '#E0E7E6', accentPrimary: '#687B86', accentSecondary: '#B3945F', flowerColors: ['#A8AA91', '#B7AA91', '#97A9A4'] },
  { grassTop: '#758265', grassRim: '#53624B', cliffLight: '#8C8273', cliffDark: '#4C4944', waterTint: '#76949A', waterFoam: '#DFE7E3', accentPrimary: '#9B8059', accentSecondary: '#73887E', flowerColors: ['#A8AA91', '#B7AA91', '#97A9A4'] },
  { grassTop: '#687A62', grassRim: '#4C6250', cliffLight: '#8B796A', cliffDark: '#4C4641', waterTint: '#73959D', waterFoam: '#E1E8E4', accentPrimary: '#64796A', accentSecondary: '#B29462', flowerColors: ['#A8AA91', '#B7AA91', '#97A9A4'] },
]

// Open water slots around the four built-in islands. Custom islands never
// overlap the Econometrics, Microeconomics, Mathematics or Macroeconomics isles.
const CUSTOM_WORLD_POSITIONS: Vec3[] = [
  [0, 0.6, -27], [0, 0.2, 27], [-31, 0.7, 2], [31, -0.5, -2],
  [-27, 1, 25], [27, 0.6, -25], [-27, -0.4, -25], [27, 1.1, 25],
  [0, 1.2, -40], [0, -0.2, 40], [-40, 0.4, 0], [40, 0.2, 0],
]

function hashString(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0
  return hash
}

export function createCustomIsland(id: SubjectId, name: string, chapters: ChapterBuilding[], slot: number): SubjectIsland {
  const hash = hashString(id)
  const position = CUSTOM_WORLD_POSITIONS[(slot - 4 + CUSTOM_WORLD_POSITIONS.length * 8) % CUSTOM_WORLD_POSITIONS.length]
  return {
    id,
    name: islandName(name),
    discipline: 'Uploaded PDF study material',
    semesterLabel: 'Uploaded material',
    detailLevel: 'standard',
    worldPosition: position,
    radius: 8.8,
    seed: hash % 10_000,
    hasWaterfall: slot % 2 === 0,
    hasRiver: slot % 3 === 0,
    observatoryLocalPos: [7.8, 0.03, -5.8],
    theme: THEMES[hash % THEMES.length],
    motion: { bobSpeed: 0.4, bobAmplitude: 0.07, driftSpeed: 0.19, driftAmplitude: 0.035, tiltAmplitude: 0.003, phaseOffset: (hash % 628) / 100 },
    chapters,
  }
}

/**
 * Hydrates islands from the persisted catalog. Each database course owns its
 * own island, keyed by the course id returned from the upload. Catalog chapters
 * are never attached to another island (such as Econometrics).
 */
export function mergeCatalogCourses(previous: SubjectIsland[], courses: CatalogCourse[]): SubjectIsland[] {
  const byCourse = new Map<string, CatalogCourse>()
  for (const course of courses) {
    if (!course.id || !Array.isArray(course.chapters)) continue
    const existing = byCourse.get(course.id)
    if (existing) {
      const seen = new Set(existing.chapters.map((chapter) => chapter.id))
      existing.chapters.push(...course.chapters.filter((chapter) => !seen.has(chapter.id)))
    } else {
      byCourse.set(course.id, { ...course, chapters: [...course.chapters] })
    }
  }
  const allChapters = new Map<string, CatalogChapter>()
  for (const course of byCourse.values()) for (const chapter of course.chapters) allChapters.set(chapter.id, chapter)

  let next = previous.map((island) => {
    const owned = byCourse.get(island.id)
    if (owned) {
      const saved = new Map(owned.chapters.map((chapter) => [chapter.id, chapter]))
      const updated = island.chapters.map((chapter, index) => {
        const fromServer = saved.get(chapter.id)
        return fromServer ? catalogChapterToBuilding(fromServer, island.id, index) : chapter
      })
      const seen = new Set(updated.map((chapter) => chapter.id))
      const added = owned.chapters.filter((chapter) => !seen.has(chapter.id))
        .map((chapter, index) => catalogChapterToBuilding(chapter, island.id, updated.length + index))
      return { ...island, name: islandName(owned.name || island.name), chapters: [...updated, ...added] }
    }
    // Built-in prototype islands only refresh chapters that already exist on them.
    const chapters = island.chapters.map((chapter, index) => {
      const fromServer = allChapters.get(chapter.id)
      return fromServer ? catalogChapterToBuilding(fromServer, island.id, index) : chapter
    })
    return chapters.some((chapter, index) => chapter !== island.chapters[index]) ? { ...island, chapters } : island
  })

  for (const course of byCourse.values()) {
    if (!course.chapters.length || next.some((island) => island.id === course.id)) continue
    const chapters = course.chapters.map((chapter, index) => catalogChapterToBuilding(chapter, course.id, index))
    next = [...next, createCustomIsland(course.id, course.name, chapters, next.length)]
  }
  return next
}
