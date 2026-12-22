import type { DirectorySlot, NavItem, PaletteToken } from '@/types/shell'

export const SHELL_NAV_ITEMS: NavItem[] = [
  { id: 'world', label: 'Archipelago', href: '#world' },
  { id: 'states', label: 'Knowledge States', href: '#states-guide' },
]

export const SEMESTER_PALETTE: PaletteToken[] = [
  {
    name: 'Warm Ivory',
    role: 'Canvas & paper surfaces',
    hex: '#FAF6ED',
    swatchClass: 'bg-ivory border border-[#b8c7b9]',
    contrastNote: 'Ground for deep ink (#1B2A22)',
  },
  {
    name: 'Forest Green',
    role: 'Primary actions & landmarks',
    hex: '#1E4D3B',
    swatchClass: 'bg-forest',
    contrastNote: '9.4:1 against Warm Ivory',
  },
  {
    name: 'Sage Green',
    role: 'Secondary surfaces & mastery cues',
    hex: '#5C8064',
    swatchClass: 'bg-sage',
    contrastNote: 'Soft tint #E3ECE4 for quiet framing',
  },
  {
    name: 'Pastel Blue',
    role: 'Atmospheric depth & reflection cues',
    hex: '#CFE2EE',
    swatchClass: 'bg-pastel-blue border border-[#96b4c8]',
    contrastNote: 'Paired with #2E526B ink',
  },
  {
    name: 'Muted Gold',
    role: 'Milestones & scholarly accents',
    hex: '#C89B3C',
    swatchClass: 'bg-gold',
    contrastNote: 'Warm parchment tint #F6EBD1',
  },
]

export const MODULAR_DIRECTORIES: DirectorySlot[] = [
  { folder: 'src/components/', purpose: 'Reusable layout & soft-isometric UI primitives' },
  { folder: 'src/pages/', purpose: 'Top-level application views & workspace shells' },
  { folder: 'src/data/', purpose: 'Typed configuration, tokens & domain datasets' },
  { folder: 'src/assets/', purpose: 'Vector emblems, illustrations & static media' },
  { folder: 'src/hooks/', purpose: 'Stateful browser & UI behavior hooks' },
  { folder: 'src/utils/', purpose: 'Pure helpers, path resolution & formatting' },
]
