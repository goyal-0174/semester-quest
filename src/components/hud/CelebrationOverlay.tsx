import { useEffect, useMemo } from 'react'
import { ArrowRight, Sparkles, X } from 'lucide-react'

export interface CelebrationContent {
  eyebrow: string
  title: string
  detail: string
  nextStep: string
}

interface Props {
  celebration: CelebrationContent
  onDismiss: () => void
}

/**
 * Short, premium milestone celebration. It only appears after a real saved
 * Gemini evaluation or checkpoint result. It never claims permanent mastery
 * unless delayed retention was actually confirmed.
 */
export function CelebrationOverlay({ celebration, onDismiss }: Props) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, 6000)
    return () => window.clearTimeout(timer)
  }, [onDismiss])

  const particles = useMemo(() => Array.from({ length: 26 }, (_, index) => ({
    id: index,
    left: `${6 + ((index * 37) % 88)}%`,
    delay: `${(index % 9) * 0.09}s`,
    duration: `${1.9 + (index % 5) * 0.35}s`,
    color: ['#B9965F', '#61775E', '#8BAFC2', '#E5DFD2', '#315F4B'][index % 5],
    rotate: `${(index * 53) % 180}deg`,
  })), [])

  return (
    <div className="sq-celebration" role="status" aria-live="polite">
      <div className="sq-confetti" aria-hidden="true">
        {particles.map((particle) => (
          <i
            key={particle.id}
            style={{
              left: particle.left,
              animationDelay: particle.delay,
              animationDuration: particle.duration,
              background: particle.color,
              transform: `rotate(${particle.rotate})`,
            }}
          />
        ))}
      </div>
      <div className="sq-celebration-card">
        <button type="button" className="sq-celebration-close" onClick={onDismiss} aria-label="Dismiss celebration"><X size={16} /></button>
        <span className="sq-celebration-icon"><Sparkles size={20} /></span>
        <p className="sq-celebration-eyebrow">{celebration.eyebrow}</p>
        <h2>{celebration.title}</h2>
        <p className="sq-celebration-detail">{celebration.detail}</p>
        <p className="sq-celebration-next"><ArrowRight size={14} /> {celebration.nextStep}</p>
      </div>
    </div>
  )
}
