import { promises as fs } from 'node:fs'
import { dirname, join } from 'node:path'
import { instanceDir } from './paths'
import { listInstanceFiles } from './instances'
import type { PackState } from '../../shared/types'

function optionsPath(instanceId: string): string {
  return join(instanceDir(instanceId), 'options.txt')
}

function irisPath(instanceId: string): string {
  return join(instanceDir(instanceId), 'config', 'iris.properties')
}

async function readText(path: string): Promise<string> {
  try {
    return await fs.readFile(path, 'utf8')
  } catch {
    return ''
  }
}

function parseOptions(text: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue
    const index = line.indexOf(':')
    if (index < 0) continue
    map.set(line.slice(0, index), line.slice(index + 1))
  }
  return map
}

function serializeOptions(map: Map<string, string>): string {
  return Array.from(map.entries())
    .map(([key, value]) => `${key}:${value}`)
    .join('\n') + '\n'
}

function parseJsonList(value: string | undefined): string[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function packEntry(name: string): string {
  return `file/${name}`
}

function entryName(entry: string): string {
  return entry.replace(/^file\//, '')
}

async function writeAtomic(path: string, content: string): Promise<void> {
  const tmp = `${path}.tmp`
  await fs.mkdir(dirname(path), { recursive: true }).catch(() => undefined)
  await fs.writeFile(tmp, content, 'utf8')
  await fs.rename(tmp, path)
}

export async function getPackState(instanceId: string): Promise<PackState> {
  const [optionsText, irisText, packs, shaders] = await Promise.all([
    readText(optionsPath(instanceId)),
    readText(irisPath(instanceId)),
    listInstanceFiles(instanceId, 'resourcepacks'),
    listInstanceFiles(instanceId, 'shaderpacks')
  ])
  const options = parseOptions(optionsText)
  const rawOrder = parseJsonList(options.get('resourcePacks'))
  const available = new Set(packs.filter((file) => file.enabled).map((file) => file.name))

  const order: string[] = []
  for (const entry of rawOrder) {
    const name = entryName(entry)
    if (!available.has(name) || order.includes(name)) continue
    order.push(name)
  }
  for (const name of available) {
    if (!order.includes(name)) order.push(name)
  }

  const shaderLine = irisText
    .split(/\r?\n/)
    .find((line) => line.startsWith('shaderPack='))
  const shaderValue = shaderLine ? shaderLine.slice('shaderPack='.length).trim() : ''
  const activeShader =
    shaderValue && shaders.some((file) => file.enabled && file.name === shaderValue)
      ? shaderValue
      : null

  return {
    order,
    incompatible: parseJsonList(options.get('incompatibleResourcePacks')),
    shader: activeShader
  }
}

export async function setPackOrder(instanceId: string, order: string[]): Promise<void> {
  const packs = await listInstanceFiles(instanceId, 'resourcepacks')
  const available = new Set(packs.map((file) => file.name))
  const clean = order.filter((name) => available.has(name))
  const path = optionsPath(instanceId)
  const map = parseOptions(await readText(path))
  map.set(
    'resourcePacks',
    JSON.stringify(['vanilla', ...clean.map(packEntry)])
  )
  await writeAtomic(path, serializeOptions(map))
}

export async function setShaderPack(instanceId: string, name: string | null): Promise<void> {
  const path = irisPath(instanceId)
  const text = await readText(path)
  const lines = text ? text.split(/\r?\n/) : []
  const filtered = lines.filter((line) => line && !line.startsWith('shaderPack='))
  filtered.push(`shaderPack=${name || ''}`)
  await writeAtomic(path, `${filtered.join('\n')}\n`)
}
