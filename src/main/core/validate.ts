import { z } from 'zod'

/**
 * Validación de la frontera IPC. El renderer es de confianza, pero validar evita que un bug,
 * una inyección o una llamada manual deje el proceso principal en un estado raro.
 */

export const idSchema = z.string().min(1).max(200)
export const safeFileNameSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[^\\/:*?"<>|]+$/, 'nombre de archivo inválido')
export const folderSchema = z.enum([
  'mods',
  'worlds',
  'saves',
  'config',
  'shaderpacks',
  'resourcepacks',
  'screenshots',
  'logs',
  'crash-reports'
])

export const settingsPatchSchema = z
  .object({
    accent: z.string().max(32),
    background: z.string().max(8_000_000),
    backgroundDim: z.number().min(0).max(1),
    glass: z.boolean(),
    animations: z.boolean(),
    javaPath: z.string().max(400),
    defaultRamMb: z.number().int().min(512).max(131_072),
    jvmArgs: z.string().max(4_000),
    aikarFlags: z.boolean(),
    showSnapshots: z.boolean(),
    closeOnPlay: z.boolean(),
    playBehavior: z.enum(['tray', 'minimize', 'keep', 'quit']),
    microsoftClientId: z.string().max(200),
    dataDir: z.string().max(400),
    customCss: z.string().max(200_000),
    discordRpc: z.boolean(),
    discordClientId: z.string().max(40),
    autoUpdateMods: z.boolean()
  })
  .partial()

export const offlineNameSchema = z
  .string()
  .trim()
  .min(3, 'mínimo 3 caracteres')
  .max(16, 'máximo 16 caracteres')
  .regex(/^[A-Za-z0-9_]+$/, 'solo letras, números y _')

const loaderTypeSchema = z.enum(['vanilla', 'fabric', 'quilt', 'forge', 'neoforge'])
const contentTypeSchema = z.enum(['mod', 'resourcepack', 'shader', 'datapack', 'modpack'])

export const createInstanceSchema = z.object({
  name: z.string().trim().min(1).max(60),
  mcVersion: z.string().min(1).max(40),
  loader: loaderTypeSchema,
  loaderVersion: z.string().max(60).optional(),
  ramMb: z.number().int().min(512).max(131_072).optional(),
  emoji: z.string().max(12).optional(),
  color: z.string().max(32).optional(),
  jvmArgs: z.string().max(4_000).optional(),
  group: z.string().max(40).optional(),
  icon: z.string().max(200_000).optional()
})

export const instancePatchSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    mcVersion: z.string().min(1).max(40),
    loader: z.object({ type: loaderTypeSchema, version: z.string().max(60).optional() }),
    ramMb: z.number().int().min(512).max(131_072),
    jvmArgs: z.string().max(4_000),
    emoji: z.string().max(12),
    color: z.string().max(32),
    javaPath: z.string().max(400),
    notes: z.string().max(10_000),
    group: z.string().max(40),
    icon: z.string().max(200_000)
  })
  .partial()

export const searchSchema = z.object({
  query: z.string().max(200),
  type: contentTypeSchema,
  mcVersion: z.string().max(40).optional(),
  loader: z.string().max(40).optional(),
  offset: z.number().int().min(0).max(10_000).optional(),
  limit: z.number().int().min(1).max(100).optional(),
  sort: z.enum(['relevance', 'downloads', 'follows', 'newest', 'updated']).optional()
})

export const installPayloadSchema = z.object({
  instanceId: idSchema,
  versionId: idSchema,
  type: contentTypeSchema,
  worldName: z.string().max(120).optional()
})

export const skinUploadSchema = z.object({
  accountId: idSchema,
  bytes: z
    .instanceof(Uint8Array)
    .refine((value) => value.length > 0 && value.length <= 2 * 1024 * 1024, 'PNG de máximo 2 MB'),
  variant: z.enum(['classic', 'slim'])
})

export const localSkinSchema = z.object({
  name: z.string().trim().min(1, 'ponle un nombre').max(40),
  bytes: z
    .instanceof(Uint8Array)
    .refine((value) => value.length > 0 && value.length <= 2 * 1024 * 1024, 'PNG de máximo 2 MB'),
  slim: z.boolean()
})

export const storagePathSchema = z.string().min(2).max(400)

export const instanceContentSchema = z.enum(['mods', 'resourcepacks', 'shaderpacks'])

export const serverAddressSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[A-Za-z0-9._-]+(:\d{1,5})?$/, 'dirección de servidor inválida')

export const worldNameSchema = z
  .string()
  .min(1)
  .max(80)
  .refine((value) => !value.includes('/') && !value.includes('\\'), 'nombre de mundo inválido')

export const packOrderSchema = z.array(z.string().max(200)).max(300)
export const shaderNameSchema = z.string().max(200).nullable()

export const modUpdateSchema = z.object({
  fileName: z.string().max(200),
  title: z.string().max(200),
  iconUrl: z.string().max(500).optional(),
  currentVersion: z.string().max(100),
  latestVersion: z.string().max(100),
  projectId: z.string().max(100),
  versionId: z.string().max(100),
  downloadUrl: z.string().url().max(1200),
  downloadName: z.string().max(200),
  sha1: z.string().max(64).optional(),
  size: z.number().int().nonnegative().optional(),
  dependencies: z
    .array(
      z.object({
        projectId: z.string().max(100).optional(),
        versionId: z.string().max(100).optional(),
        name: z.string().max(200).optional()
      })
    )
    .max(30)
})

export const versionFiltersSchema = z.object({
  mcVersion: z.string().max(40).optional(),
  loader: z.string().max(40).optional()
})

export const optionalNameSchema = z.string().trim().min(1).max(60)
export const versionTagSchema = z.string().max(40)

export function parseInput<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    const where = issue?.path.join('.') || 'entrada'
    throw new Error(`Datos inválidos en ${where}: ${issue?.message || 'formato no válido'}`)
  }
  return result.data
}
