/**
 * Minimal NumPy .npy parser (v1.0 / v2.0 / v3.0, little-endian float32/float64).
 * Files in the NASA telemanom dataset are C-order "<f8" arrays shaped (steps, inputs).
 */

export interface NpyHeader {
  descr: string
  fortranOrder: boolean
  shape: number[]
  dataOffset: number
  headerLen: number
}

export interface NpyArray {
  shape: number[]
  data: Float32Array | Float64Array
}

export function readNpyHeader(buf: Buffer): NpyHeader {
  // magic: 0x93 + "NUMPY"
  if (buf.length < 10 || buf[0] !== 0x93 || buf.toString('latin1', 1, 6) !== 'NUMPY') {
    throw new Error('Not a valid .npy file')
  }
  const major = buf[6]
  let headerLen: number
  let offset: number
  if (major === 1) {
    headerLen = buf.readUInt16LE(8)
    offset = 10
  } else {
    headerLen = buf.readUInt32LE(8)
    offset = 12
  }
  const header = buf.toString('latin1', offset, offset + headerLen)

  const descrMatch = header.match(/'descr':\s*'([^']+)'/)
  const fortranMatch = header.match(/'fortran_order':\s*(True|False)/)
  const shapeMatch = header.match(/'shape':\s*\(([^)]*)\)/)
  if (!descrMatch || !fortranMatch || !shapeMatch) {
    throw new Error('Malformed .npy header dict')
  }
  const shape = shapeMatch[1]
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => parseInt(s, 10))

  return {
    descr: descrMatch[1],
    fortranOrder: fortranMatch[1] === 'True',
    shape,
    dataOffset: offset + headerLen,
    headerLen,
  }
}

function makeView(buf: Buffer, descr: string, offset: number, count: number): Float32Array | Float64Array {
  if (descr === '<f8' || descr === 'float64') {
    return new Float64Array(buf.buffer, buf.byteOffset + offset, count)
  }
  if (descr === '<f4' || descr === 'float32') {
    return new Float32Array(buf.buffer, buf.byteOffset + offset, count)
  }
  if (descr === '<i8') {
    const src = new BigInt64Array(buf.buffer, buf.byteOffset + offset, count)
    const out = new Float64Array(count)
    for (let i = 0; i < count; i++) out[i] = Number(src[i])
    return out
  }
  throw new Error(`Unsupported dtype: ${descr}`)
}

/** Parse a full .npy file into a flat typed array (row-major). */
export function parseNpy(buf: Buffer): NpyArray {
  const header = readNpyHeader(buf)
  if (header.fortranOrder) throw new Error('Fortran-order arrays are not supported')
  const count = header.shape.reduce((a, b) => a * b, 1)
  const data = makeView(buf, header.descr, header.dataOffset, count)
  return { shape: header.shape, data }
}
