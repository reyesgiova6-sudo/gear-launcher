/**
 * Comprueba que un buffer es un ASAR cargable por Electron: cabecera Pickle válida y
 * `package.json` con el punto de entrada real dentro del archivo.
 *
 * Motivo: publicar un `app.asar` inválido deja a los usuarios con un launcher que no arranca.
 */
interface AsarHeader {
  files?: Record<string, unknown>
}

function readHeader(buffer: Buffer): AsarHeader | null {
  // Formato Pickle de ASAR: [4][tamaño de cabecera][tamaño JSON][JSON].
  if (buffer.length < 16 || buffer.readUInt32LE(0) !== 4) return null

  const outerSize = buffer.readUInt32LE(4)
  if (outerSize <= 0 || 8 + outerSize > buffer.length) return null

  const inner = buffer.subarray(8, 8 + outerSize)
  if (inner.length < 8) return null

  const stringLength = inner.readUInt32LE(4)
  if (stringLength <= 0 || 8 + stringLength > inner.length) return null

  try {
    const parsed = JSON.parse(inner.subarray(8, 8 + stringLength).toString('utf8'))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function isLoadableAsar(buffer: Buffer, entry = 'main'): boolean {
  const header = readHeader(buffer)
  if (!header?.files) return false

  const files = header.files as Record<string, { files?: Record<string, unknown> } | undefined>
  if (!files['package.json']) return false

  if (entry === 'main') {
    const out = files['out']?.files as Record<string, { files?: Record<string, unknown> }> | undefined
    const main = out?.['main']?.files as Record<string, unknown> | undefined
    if (!main?.['index.js']) return false
  }

  return true
}
