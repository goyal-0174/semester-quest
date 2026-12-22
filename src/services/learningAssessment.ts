import type { ChapterBuilding } from '@/types/archipelago'
import type { LearningStage } from './learningProvider'

export interface AssessmentResult {
  passed: boolean
  matchedConcepts: string[]
  feedback: string
}

/** Prototype-only signal: requires a developed attempt plus two chapter keywords. */
export function assessLearningAttempt(
  chapter: ChapterBuilding,
  stage: LearningStage,
  response: string,
): AssessmentResult {
  const words = response.trim().split(/\s+/).filter(Boolean)
  const stageLabel = stage === 'recall' ? 'recall' : stage === 'teach_back' ? 'teach-back' : 'application'
  const normalized = response.toLocaleLowerCase()
  const matchedConcepts = chapter.learningPrompt.expectedKeywords.filter((keyword) =>
    normalized.includes(keyword.toLocaleLowerCase()),
  )
  const passed = words.length >= 12 && matchedConcepts.length >= 2
  if (passed) {
    return {
      passed,
      matchedConcepts,
      feedback: `Your ${stageLabel} response connects ${matchedConcepts.slice(0, 3).join(' and ')} to the chapter. This prototype's keyword check is only a practice signal, not a reliable judgment of correctness.`,
    }
  }
  return {
    passed,
    matchedConcepts,
    feedback: words.length < 12
      ? 'Add a little more reasoning: explain the idea and why it applies, rather than giving only a short phrase.'
      : `Your ${stageLabel} response needs a clearer link to the chapter concepts. Try to use at least two of these ideas: ${chapter.learningPrompt.expectedKeywords.slice(0, 4).join(', ')}. This is a simple prototype check, not AI grading.`,
  }
}

export const STAGE_ORDER: LearningStage[] = ['recall', 'teach_back', 'application']
