/** Convierte un nombre en una carpeta legible: "Mi Mundo Épico" → "mi-mundo-epico". */
export function slugify(name: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return clean || 'instancia'
}
