export type KnowledgeState3D =
  | 'solid'
  | 'fading'
  | 'dashed_ghost'
  | 'under_construction'

/**
 * 0 = Not studied (ghost)
 * 1 = Learning initiated (scaffolding)
 * 2 = Recall demonstrated (1st floor)
 * 3 = Teach-back demonstrated (2nd/3rd floor)
 * 4 = Application demonstrated (upper terrace/wings)
 * 5 = Delayed retention demonstrated (complete spire & warm illumination)
 */
export type BuildingStage = 0 | 1 | 2 | 3 | 4 | 5

export type ArchitectureType =
  | 'library'
  | 'laboratory'
  | 'research_center'
  | 'spire_tower'
  | 'modern_glass'

export type Vec3 = [number, number, number]

export interface LearningPromptSample {
  recallPrompt: string
  recallHint: string
  teachBackPrompt: string
  applicationPrompt: string
  expectedKeywords: string[]
}

export interface ChapterBuilding {
  id: string
  subjectId: SubjectId
  name: string
  shortCode: string
  topicSummary: string
  state: KnowledgeState3D
  stage: BuildingStage
  architecture: ArchitectureType
  localPosition: Vec3
  rotationY: number
  recallScore: number | null
  explanationScore: number | null
  applicationScore: number | null
  lastAssessed: string
  nextReassessment: string
  attentionReason: string
  repeatedMistakes: string[]
  recommendedActivity: string
  /** Higher number = higher revision urgency for the Observatory spotlight */
  revisionPriority: number
  /** Independent from the six-stage progression; a student can advance elsewhere while this remains true. */
  needsRevision?: boolean
  /** Completion is tracked separately from mastery. */
  completionStatus?: 'not_started' | 'in_progress' | 'completed'
  foundational?: boolean
  masteryStatus?: 'not_mastered' | 'needs_revision' | 'mastered'
  supportAttempts?: number
  checkpointPassed?: boolean
  nextAction?: 'continue' | 'revise' | 'basic_checkpoint'
  misconception?: string
  /** Compact audit trail used by the Observatory to detect repeated forgetting. */
  revisionHistory?: Array<{ date: string; reason: string; score?: number }>
  learningPrompt: LearningPromptSample
}

export type SubjectId = 'econometrics' | 'microeconomics' | 'macroeconomics' | 'mathematics' | (string & {})

export interface IslandThemePalette {
  grassTop: string
  grassRim: string
  cliffLight: string
  cliffDark: string
  waterTint: string
  waterFoam: string
  accentPrimary: string
  accentSecondary: string
  flowerColors: [string, string, string]
}

export interface IslandMotionProfile {
  bobSpeed: number
  bobAmplitude: number
  driftSpeed: number
  driftAmplitude: number
  tiltAmplitude: number
  phaseOffset: number
}

export interface SubjectIsland {
  id: SubjectId
  name: string
  discipline: string
  semesterLabel: string
  detailLevel: 'benchmark' | 'standard'
  worldPosition: Vec3
  radius: number
  seed: number
  hasWaterfall: boolean
  hasRiver: boolean
  observatoryLocalPos: Vec3
  theme: IslandThemePalette
  motion: IslandMotionProfile
  chapters: ChapterBuilding[]
}

export type CameraFocusTarget =
  | { kind: 'archipelago' }
  | { kind: 'island'; subjectId: SubjectId }
  | { kind: 'building'; subjectId: SubjectId; buildingId: string }
  | { kind: 'observatory'; subjectId: SubjectId }
