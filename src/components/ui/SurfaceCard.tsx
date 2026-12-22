import type { ReactNode } from 'react'
import type { SurfaceAccent } from '@/types/shell'
import { cn } from '@/utils/cn'

interface SurfaceCardProps {
  children: ReactNode
  as?: 'section' | 'article' | 'div'
  accent?: SurfaceAccent
  className?: string
  id?: string
}

const ACCENT_TOP_BORDER: Record<SurfaceAccent, string> = {
  forest: 'border-t-4 border-t-forest',
  sage: 'border-t-4 border-t-sage',
  blue: 'border-t-4 border-t-slate-blue',
  gold: 'border-t-4 border-t-gold',
}

/**
 * Elevated warm-ivory card container with soft-isometric paper depth.
 */
export function SurfaceCard({
  children,
  as: Component = 'div',
  accent,
  className,
  id,
}: SurfaceCardProps) {
  return (
    <Component
      id={id}
      className={cn(
        'iso-surface rounded-2xl p-6 sm:p-8',
        accent && ACCENT_TOP_BORDER[accent],
        className,
      )}
    >
      {children}
    </Component>
  )
}
