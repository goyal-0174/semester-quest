import type { ChapterBuilding, SubjectIsland } from '@/types/archipelago'

export type LearningStage = 'recall' | 'teach_back' | 'application'
export type LearningRole = 'student' | 'assistant'

export type LearningNextAction = 'continue' | 'revise' | 'basic_checkpoint'

export interface LearningEvaluation {
  stage: LearningStage | 'delayed_retention'
  status: 'pending' | 'successful' | 'failed'
  score: number | null
  feedback: string
  misconceptions: string[]
  evidence: string[]
  confidence: number | null
  nextAction?: LearningNextAction
  revisionConcepts?: string[]
}

export interface LearningResult {
  sessionId: string
  turnId: string
  text: string
  strategy?: string
  evaluation: LearningEvaluation
  modelVersion: string
}

export interface LearningMessage {
  id: string
  role: LearningRole
  text: string
  stage: LearningStage
  kind?: 'tutor' | 'support' | 'checkpoint'
  evaluation?: LearningEvaluation
}

export interface LearningContext {
  subject: SubjectIsland
  chapter: ChapterBuilding
  stage: LearningStage
  selectedSources: string[]
  previousAttempts: string[]
  learningHistory: string[]
  knowledgeState: ChapterBuilding['state']
}

export interface LearningProvider {
  respondToStudent(message: string, context: LearningContext, idempotencyKey?: string): Promise<LearningResult>
  getPrompt(context: LearningContext): Promise<LearningResult>
  getProgressiveHint(context: LearningContext, attempt: string, idempotencyKey?: string): Promise<LearningResult>
}

const mockResult = (text: string, stage: LearningStage): LearningResult => ({
  sessionId: 'local-demo',
  turnId: `local-${Date.now()}`,
  text,
  evaluation: { stage, status: 'pending', score: null, feedback: 'Local demo guidance is not evaluated or saved.', misconceptions: [], evidence: [], confidence: null },
  modelVersion: 'local-demo-mock',
})

/** Explicit local-only provider retained for tests and offline demos; it is never used by the live workspace. */
export const mockLearningProvider: LearningProvider = {
  async respondToStudent(message, context) {
    const nudge = context.stage === 'recall'
      ? 'You have made a useful first attempt. Can you connect the main idea to the assumptions in this chapter?'
      : context.stage === 'teach_back'
        ? 'That is a good starting point. Try explaining the causal chain in your own words, then name one limitation.'
        : 'Now apply the idea to a different case. State your prediction first, then justify it with the chapter concept.'
    return mockResult(`I have your response: “${message.trim().slice(0, 180)}${message.trim().length > 180 ? '…' : ''}”\n\n${nudge}\n\nThis is prototype guidance, not an AI-generated or correctness-verified answer.`, context.stage)
  },
  async getPrompt({ chapter, stage }) {
    return mockResult(stage === 'recall' ? chapter.learningPrompt.recallPrompt : stage === 'teach_back' ? chapter.learningPrompt.teachBackPrompt : chapter.learningPrompt.applicationPrompt, stage)
  },
  async getProgressiveHint({ chapter, stage }, attempt) {
    const text = stage === 'recall' ? chapter.learningPrompt.recallHint : stage === 'teach_back' ? `Start with the key relationship in “${chapter.topicSummary}”, then explain it as if your peer has not seen the formula. Your attempt: “${attempt.slice(0, 100)}”.` : `Identify the relevant concept in “${chapter.topicSummary}”, then work through the case one step at a time. Avoid jumping straight to a conclusion.`
    return mockResult(text, stage)
  },
}

export function createLearningContext(island: SubjectIsland, chapter: ChapterBuilding, stage: LearningStage, previousAttempts: string[]): LearningContext {
  return { subject: island, chapter, stage, selectedSources: [], previousAttempts, learningHistory: [chapter.lastAssessed, chapter.attentionReason], knowledgeState: chapter.state }
}
