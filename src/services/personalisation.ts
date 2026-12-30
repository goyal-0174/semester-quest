export const LEARNER_NAME_KEY = 'semester-quest.learner-name'
export const MAX_LEARNER_NAME_LENGTH = 80

export type GreetingPeriod = 'morning' | 'afternoon' | 'evening' | 'late_night'

export type TimeGreeting = {
  period: GreetingPeriod
  headline: string
  subline: string
}

/** Collapses whitespace and trims. Returns an empty string for blank input. */
export function sanitizeLearnerName(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEARNER_NAME_LENGTH).trim()
}

/** Reads the learner's local display name. Never sent to the Worker or Gemini. */
export function readLearnerName(): string {
  try {
    return sanitizeLearnerName(window.localStorage.getItem(LEARNER_NAME_KEY))
  } catch {
    return ''
  }
}

/** Saves the learner's local display name. Returns the saved value, or '' for blank input. */
export function saveLearnerName(value: string): string {
  const name = sanitizeLearnerName(value)
  if (!name) return ''
  try {
    window.localStorage.setItem(LEARNER_NAME_KEY, name)
  } catch {
    // The name still works for this session when browser storage is unavailable.
  }
  return name
}

export function learnerInitials(name: string): string {
  const words = sanitizeLearnerName(name).split(' ').filter(Boolean)
  if (words.length === 0) return 'SQ'
  return words.slice(0, 2).map((word) => word[0]?.toUpperCase() ?? '').join('')
}

/**
 * Local-time greeting. Ranges:
 * 05:00-11:59 morning, 12:00-16:59 afternoon, 17:00-20:59 evening, 21:00-04:59 late night.
 */
export function timeGreeting(now: Date, name?: string): TimeGreeting {
  const hour = now.getHours()
  const clean = sanitizeLearnerName(name)
  if (hour >= 5 && hour < 12) {
    return {
      period: 'morning',
      headline: clean ? `Good morning, ${clean}.` : 'Good morning.',
      subline: 'Ready to make today count?',
    }
  }
  if (hour >= 12 && hour < 17) {
    return {
      period: 'afternoon',
      headline: clean ? `Good afternoon, ${clean}.` : 'Good afternoon.',
      subline: 'Your next learning milestone awaits.',
    }
  }
  if (hour >= 17 && hour < 21) {
    return {
      period: 'evening',
      headline: clean ? `Good evening, ${clean}.` : 'Good evening.',
      subline: "Let's make some progress today.",
    }
  }
  return {
    period: 'late_night',
    headline: 'Hello, night owl!',
    subline: clean ? `Still exploring, ${clean}? Let's make this session worthwhile.` : "Still exploring? Let's make this session worthwhile.",
  }
}

/** Milliseconds until the next local greeting boundary (05:00, 12:00, 17:00 or 21:00). */
export function millisecondsUntilNextGreetingChange(now: Date): number {
  const boundaries = [5, 12, 17, 21]
  let best = Number.POSITIVE_INFINITY
  for (const dayOffset of [0, 1]) {
    for (const hour of boundaries) {
      const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour, 0, 0, 0)
      const difference = candidate.getTime() - now.getTime()
      if (difference > 0 && difference < best) best = difference
    }
  }
  if (!Number.isFinite(best)) return 60_000
  return Math.min(Math.max(best + 250, 1_000), 12 * 60 * 60 * 1_000)
}
