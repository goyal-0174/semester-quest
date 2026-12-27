import type { ChapterBuilding, SubjectId, SubjectIsland } from '@/types/archipelago'

interface ReferenceSemesterWorldProps {
  islands: SubjectIsland[]
  selectedBuildingId: string | null
  onSelectIsland: (id: SubjectId) => void
  onSelectBuilding: (islandId: SubjectId, chapter: ChapterBuilding) => void
  onSelectObservatory: (id: SubjectId) => void
}

const islandLayout: Record<SubjectId, [number, number]> = {
  macroeconomics: [380, 250],
  microeconomics: [1220, 250],
  econometrics: [380, 610],
  mathematics: [1220, 610],
}

const islandTop = 'M-238,-22 L-60,-105 L0,-132 L238,-22 L238,7 L85,80 L0,120 L-238,12 Z'
const islandMiddle = 'M-238,-22 L-60,-105 L0,-132 L238,-22 L238,7 L85,80 L0,120 L-238,12 Z'

function StateRing({ state }: { state: ChapterBuilding['state'] }) {
  if (state === 'solid') return <ellipse cx="0" cy="3" rx="25" ry="9" fill="none" stroke="#6D9A79" strokeWidth="2.3" />
  if (state === 'fading') return <ellipse cx="0" cy="3" rx="27" ry="10" fill="none" stroke="#D2B56C" strokeWidth="2.4" />
  if (state === 'under_construction') return <ellipse cx="0" cy="3" rx="27" ry="10" fill="none" stroke="#9BB3BA" strokeWidth="1.7" strokeDasharray="5 3" />
  return <ellipse cx="0" cy="3" rx="27" ry="10" fill="none" stroke="#99A4A5" strokeWidth="1.5" strokeDasharray="4 4" />
}

function ChapterStructure({ chapter }: { chapter: ChapterBuilding }) {
  const ghost = chapter.state === 'dashed_ghost'
  const building = chapter.state === 'under_construction'
  const fading = chapter.state === 'fading'
  const wall = ghost ? '#F9F8F3' : fading ? '#D9D7D0' : '#F7F5EF'
  const outline = ghost ? '#A7B0AF' : fading ? '#A8AAA4' : '#A5AAA4'
  const roof = chapter.architecture === 'laboratory' || chapter.architecture === 'modern_glass' ? '#7FA4C4' : chapter.architecture === 'research_center' ? '#8AAE98' : '#E8E6DE'
  const opacity = ghost ? 0.66 : fading ? 0.76 : 1

  return <g opacity={opacity}>
    <StateRing state={chapter.state} />
    {ghost ? <g fill="none" stroke={outline} strokeWidth="2" strokeDasharray="5 4">
      <path d="M-22 0V-44L0-55L22-44V0Z"/><path d="M-22-44L0-31L22-44M0-31V-55"/>
    </g> : building ? <g>
      <path d="M-21 2V-32L0-44L21-32V2Z" fill="#E9E7DE" stroke="#9DA8A4" strokeWidth="2"/>
      <path d="M-21-32L0-20L21-32M0-20V-44" fill="none" stroke="#AAB4B0" strokeWidth="1.5"/>
      <path d="M-27 4V-48M27 4V-48M-30-38H30M-30-20H30" fill="none" stroke="#B39A67" strokeWidth="2" opacity=".72"/>
      <path d="M-15-13H15" stroke="#A2ADA8" strokeWidth="2"/>
    </g> : <g stroke={outline} strokeWidth="2" strokeLinejoin="round">
      {chapter.architecture === 'library' ? <g>
        <path d="M-28-36L0-51L28-36V-30H-28Z" fill="#E8E6DE"/>
        <path d="M-24-30H24V1H-24Z" fill={wall}/>
        <path d="M-15 1V-18A7 7 0 0 1 -1-18V1M5 1V-18A7 7 0 0 1 19-18V1" fill="#DDE4E2" stroke="#A7B0AE"/>
        <path d="M-30 2H30V8H-30Z" fill="#82A88D" stroke="#82A88D"/>
      </g> : chapter.architecture === 'laboratory' ? <g>
        <path d="M-17 4V-63H17V4Z" fill={wall}/><path d="M-21-63L0-74L21-63Z" fill={roof}/>
        <path d="M-10-52V-14M10-52V-14" stroke="#C8D2D0" strokeWidth="2"/><path d="M-17-2H17" stroke="#8D9C9D" strokeWidth="3"/>
      </g> : chapter.architecture === 'spire_tower' ? <g>
        <path d="M-19 4V-50H19V4Z" fill={wall}/><path d="M-23-50L0-73L23-50Z" fill="#E4E2DA"/>
        <path d="M-7 4V-25A7 7 0 0 1 7-25V4" fill="#D7E0E0"/><path d="M-22 5H22V10H-22Z" fill="#6E997C" stroke="#6E997C"/>
      </g> : <g>
        <path d="M-28 3V-33L-20-41H22L28-35V3Z" fill={wall}/>
        <path d="M-31-35H31V-28H-31Z" fill={roof}/><path d="M-17-23V-5M0-23V-5M17-23V-5" stroke="#A3B6BA" strokeWidth="3"/>
        <path d="M-31 4H31V10H-31Z" fill={chapter.architecture === 'research_center' ? '#7DA287' : '#D7D4CB'} stroke="none"/>
      </g>}
      {chapter.stage >= 4 && <path d="M-25-43H25" stroke="#D5BA75" strokeWidth="2.5"/>}
    </g>}
    <title>{chapter.name} · {chapter.state.replace('_', ' ')}</title>
  </g>
}

function Observatory({ onClick, spotlight }: { onClick: () => void; spotlight: boolean }) {
  return <g className="reference-observatory" role="button" tabIndex={0} aria-label="Open subject observatory" onClick={(event) => { event.stopPropagation(); onClick() }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onClick() } }}>
    <title>Subject observatory · {spotlight ? 'revision priority available' : 'subject overview'}</title>
    <ellipse cy="8" rx="42" ry="14" fill="#c7c4b9" opacity=".55"/>
    <path d="M-37 0H37V11H-37Z" fill="#D6D4CD" stroke="#A7ABAA" strokeWidth="2"/>
    <path d="M-31-2H31V4H-31Z" fill="#F8F7F1" stroke="#A6ACAB" strokeWidth="2"/>
    <path d="M-29-2A29 27 0 0 1 29-2Z" fill="#90ACB6" stroke="#899FA7" strokeWidth="2.5"/>
    <path d="M0-28V-3" stroke="#D7E2E2" strokeWidth="3"/>
    <path d="M8-25L22-38" stroke="#9B9D91" strokeWidth="5" strokeLinecap="round"/>
    <circle cx="23" cy="-39" r="3.8" fill={spotlight ? '#D6B875' : '#D2DFE1'} stroke="#8C999B" strokeWidth="1.3"/>
    {spotlight && <ellipse cy="7" rx="43" ry="15" fill="none" stroke="#D6B875" strokeWidth="2" opacity=".9"/>}
  </g>
}

function SubjectIsland({ island, centered = false, selectedBuildingId, onSelect, onSelectBuilding, onSelectObservatory }: {
  island: SubjectIsland
  centered?: boolean
  selectedBuildingId: string | null
  onSelect: () => void
  onSelectBuilding: (chapter: ChapterBuilding) => void
  onSelectObservatory: () => void
}) {
  const [cx, cy] = centered ? [0, 0] : islandLayout[island.id]
  const ghostCount = island.chapters.filter((chapter) => chapter.state === 'dashed_ghost').length
  const fadingCount = island.chapters.filter((chapter) => chapter.state === 'fading').length
  const stateSummary = ghostCount ? `${ghostCount} Ghost` : fadingCount ? `${fadingCount} Fading` : ''
  const ox = island.observatoryLocalPos[0] * 18 + island.observatoryLocalPos[2] * 7
  const oy = island.observatoryLocalPos[2] * 6 - island.observatoryLocalPos[0] * 3

  return <g transform={`translate(${cx} ${cy})`}>
    <g className="reference-subject-label" role="button" tabIndex={0} aria-label={`Open ${island.name.replace(' Island', '')}`} onClick={onSelect} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect() } }}>
      <title>Open {island.name.replace(' Island', '')}</title>
      <rect x="-145" y="-170" width="290" height="52" rx="26" fill="#ffffff" stroke="#e6e8e5" strokeWidth="1.2" filter="url(#labelShadow)"/>
      <text x="-122" y="-137" className="reference-island-name">{island.name.replace(' Island', '')}</text>
      {stateSummary && <text x="112" y="-137" textAnchor="end" className="reference-island-state">· {stateSummary}</text>}
    </g>

    <ellipse cx="0" cy="116" rx="245" ry="35" fill="#64747a" opacity=".13" filter="url(#softShadow)"/>
    <path d={islandMiddle} transform="translate(0 42)" fill="#C8C6BD" stroke="#b9b8b1" strokeWidth="1.3"/>
    <path d="M-200 3L0 100L196 8L196 31L0 126L-200 27Z" transform="translate(0 39)" fill="#E5E1D7" stroke="#c8c5bb" strokeWidth="1.2"/>
    <path d={islandTop} fill="#F8F7F1" stroke="#d1cec4" strokeWidth="2" onClick={onSelect}/>
    <path d="M-236 9L0 116L84 76" fill="none" stroke="#FFFFFF" strokeWidth="7" opacity=".68" pointerEvents="none"/>
    <path d="M-215-19L0-120L217-20" fill="none" stroke="#FFFFFF" strokeWidth="2" opacity=".8" pointerEvents="none"/>

    <path d="M-82 60L0 22L82 60L0 99Z" transform="translate(0 25)" fill="#D8D4CB" stroke="#bdbab1" strokeWidth="1.5"/>
    <path d="M-82 54L0 17L82 54L0 92Z" fill="#F5F3ED" stroke="#D0CEC5" strokeWidth="1.5"/>
    {[-1, 1].map((direction) => <g key={direction} transform={`translate(${direction * 49} 46) skewY(-25)`}>
      {[0, 1, 2, 3, 4].map((step) => <path key={step} d={`M${-20 + step * 2} ${step * 8}H${20 - step * 2}`} stroke="#BDBAB2" strokeWidth="3"/>)}
    </g>)}

    {island.chapters.map((chapter) => {
      const x = chapter.localPosition[0] * 25 + chapter.localPosition[2] * 9
      const y = chapter.localPosition[2] * 10 - chapter.localPosition[0] * 4.6
      return <g key={chapter.id} className={`reference-building ${selectedBuildingId === chapter.id ? 'selected' : ''}`} transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-label={`Open ${chapter.name} · ${chapter.state.replace('_', ' ')}`} onClick={(event) => { event.stopPropagation(); onSelectBuilding(chapter) }} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onSelectBuilding(chapter) } }}>
        {selectedBuildingId === chapter.id && <ellipse cy="4" rx="35" ry="17" fill="none" stroke="#8BAFC2" strokeWidth="2.5"/>}
        <ChapterStructure chapter={chapter}/>
      </g>
    })}
    <g transform={`translate(${ox} ${oy - 8})`}><Observatory onClick={onSelectObservatory} spotlight={fadingCount > 0}/></g>
  </g>
}

export function ReferenceSemesterWorld({ islands, selectedBuildingId, onSelectIsland, onSelectBuilding, onSelectObservatory }: ReferenceSemesterWorldProps) {
  const compact = islands.length === 1
  const displayedIslands = compact ? [{ island: islands[0], position: [0, 0] as [number, number] }] : islands.map((island) => ({ island, position: islandLayout[island.id] }))

  return <svg className={`reference-world-svg ${compact ? 'single-island' : ''}`} viewBox={compact ? "-380 -250 760 500" : "0 0 1600 880"} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Semester Quest isometric subject islands">
    <defs>
      <linearGradient id="referenceSky" x1="0" y1="0" x2="0.04" y2="1"><stop stopColor="#D8EBF3"/><stop offset=".57" stopColor="#EDF1EE"/><stop offset="1" stopColor="#F8F7F1"/></linearGradient>
      <filter id="softShadow" x="-30%" y="-30%" width="160%" height="180%"><feGaussianBlur stdDeviation="13"/></filter>
      <filter id="labelShadow" x="-20%" y="-30%" width="140%" height="170%"><feDropShadow dx="0" dy="5" stdDeviation="5" floodColor="#53636a" floodOpacity=".18"/></filter>
      <filter id="cloudBlur" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="18"/></filter>
    </defs>
    <rect width="1600" height="880" fill="url(#referenceSky)"/>
    <g filter="url(#cloudBlur)" fill="#ffffff" opacity=".47" aria-hidden="true">
      <ellipse cx="280" cy="805" rx="270" ry="68"/><ellipse cx="680" cy="842" rx="320" ry="57"/><ellipse cx="1320" cy="816" rx="310" ry="74"/>
    </g>
    <g className="reference-sparkles" fill="#fff" opacity=".88" aria-hidden="true">
      <path d="M810 92L817 111L836 118L817 125L810 144L803 125L784 118L803 111Z"/><path d="M1515 144L1519 155L1530 159L1519 163L1515 174L1511 163L1500 159L1511 155Z"/><path d="M120 280L124 291L135 295L124 299L120 310L116 299L105 295L116 291Z"/><path d="M845 491L850 505L864 510L850 515L845 529L840 515L826 510L840 505Z"/>
    </g>
    {displayedIslands.map(({ island, position }) => <g key={island.id} transform={compact ? `translate(${position[0]} ${position[1]}) scale(1.15)` : undefined}>
      <SubjectIsland centered={compact} island={island} selectedBuildingId={selectedBuildingId} onSelect={() => onSelectIsland(island.id)} onSelectBuilding={(chapter) => onSelectBuilding(island.id, chapter)} onSelectObservatory={() => onSelectObservatory(island.id)}/>
    </g>)}
  </svg>
}
