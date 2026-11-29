const ALLOWED_HOSTS = [
  'github.com',
  'githubusercontent.com',
  'modrinth.com',
  'minecraft.net',
  'mojang.com',
  'microsoft.com',
  'live.com',
  'xbox.com',
  'discord.com',
  'youtube.com'
]

/** Solo se abren enlaces https de dominios conocidos. */
export function isAllowedExternalUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false
    const host = url.hostname.toLowerCase()
    return ALLOWED_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
  } catch {
    return false
  }
}
