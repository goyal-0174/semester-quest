import { useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import { MAX_LEARNER_NAME_LENGTH, sanitizeLearnerName } from '@/services/personalisation'

interface Props {
  onContinue: (name: string) => void
}

export function WelcomeScreen({ onContinue }: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleaned = sanitizeLearnerName(name)
    if (!cleaned) {
      setError('Enter a name so we can greet you.')
      return
    }
    onContinue(cleaned)
  }

  return (
    <main className="sq-welcome" aria-labelledby="sq-welcome-title">
      <svg className="sq-welcome-arches" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path className="fill-soft" d="M980 900V410a210 210 0 0 1 420 0v490Z" />
        <path d="M1030 900V420a160 160 0 0 1 320 0v480" />
        <path d="M1090 900V435a100 100 0 0 1 200 0v465" />
        <path d="M1140 900V455a50 50 0 0 1 100 0v445" />
        <path d="M180 900V250a270 270 0 0 1 540 0v650" />
        <path d="M240 900V270a210 210 0 0 1 420 0v630" />
        <line x1="0" y1="802" x2="1440" y2="802" />
        <line x1="0" y1="844" x2="1440" y2="844" />
      </svg>
      <section className="sq-welcome-card">
        <span className="sq-welcome-mark" aria-hidden="true">
          <svg viewBox="0 0 42 36">
            <path d="M4 31V20A16 16 0 0 1 36 20V31" />
            <path d="M11 31V21A9 9 0 0 1 29 21V31" />
            <path d="M18 31V23A2 2 0 0 1 22 23V31" />
          </svg>
        </span>
        <p className="eyebrow">SEMESTER QUEST</p>
        <h1 id="sq-welcome-title">Welcome to your <em>learning space.</em></h1>
        <p className="sq-welcome-copy">A calm place to build understanding that lasts. Tell us what to call you, then step into your semester world.</p>
        <form className="sq-welcome-form" onSubmit={submit} noValidate>
          <label htmlFor="sq-welcome-name">What should we call you?</label>
          <div className="sq-welcome-field">
            <input
              id="sq-welcome-name"
              name="learner-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                if (error) setError('')
              }}
              maxLength={MAX_LEARNER_NAME_LENGTH}
              autoComplete="given-name"
              autoFocus
              placeholder="Your name"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'sq-welcome-error' : undefined}
            />
            <button type="submit" className="sq-welcome-continue">Continue <ArrowRight size={16} /></button>
          </div>
          {error && <p id="sq-welcome-error" role="alert" className="sq-welcome-error">{error}</p>}
        </form>
        <p className="sq-welcome-note">Your name stays in this browser. No account, email or phone number is needed.</p>
      </section>
    </main>
  )
}
