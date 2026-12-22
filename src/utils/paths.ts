/**
 * Resolves a static public path against Vite's configured `BASE_URL`
 * so assets work identically in local dev (`/`) and GitHub Pages (`/semester-quest/`).
 */
export function withBasePath(relativePath: string): string {
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`
  const cleaned = relativePath.replace(/^\/+/, '')
  return `${base}${cleaned}`
}
