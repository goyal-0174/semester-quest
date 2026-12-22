export type NavItemId = 'world' | 'states'

export interface NavItem {
  id: NavItemId
  label: string
  href: string
}

export type SurfaceAccent = 'forest' | 'sage' | 'blue' | 'gold'

export interface PaletteToken {
  name: string
  role: string
  hex: string
  swatchClass: string
  contrastNote: string
}

export interface DirectorySlot {
  folder: string
  purpose: string
}
