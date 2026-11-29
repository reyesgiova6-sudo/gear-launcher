import type { GearApi } from '../../shared/api'

declare global {
  interface Window {
    gear: GearApi
  }
}

export {}
