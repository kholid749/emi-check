import { failure } from "./emi-error"
export type Field = {
  quantity: "E" | "H"
  file: string
  x: number[]
  y: number[]
  z: number[]
  scale: number
  components: number
  frames: { f: number }[]
}

// run_sim.py writes [frequency][realX,imagX,...][z][y][x].
export function fieldPeaks(field: Field, data: Int16Array) {
  const { x, y, z, frames, scale } = field
  const size = x.length * y.length * z.length
  if (
    !size ||
    ![x, y, z].every((axis) => axis.every(Number.isFinite)) ||
    frames.some(({ f }) => !Number.isFinite(f) || f <= 0) ||
    !frames.length ||
    field.components !== 6 ||
    data.length !== frames.length * 6 * size ||
    !Number.isFinite(scale) ||
    scale <= 0
  )
    throw failure("invalid_results", "Invalid frequency-domain field volume")
  return frames.map(({ f }, frame) => {
    let max = 0
    let index = 0
    for (let i = 0; i < size; i++) {
      let power = 0
      for (let c = 0; c < 6; c++) power += data[(frame * 6 + c) * size + i] ** 2
      if (power > max) {
        max = power
        index = i
      }
    }
    return {
      frequencyHz: f,
      peakMagnitude: Math.sqrt(max) * scale,
      positionMm:
        max === 0
          ? null
          : [
              x[index % x.length],
              y[Math.floor(index / x.length) % y.length],
              z[Math.floor(index / (x.length * y.length))],
            ],
    }
  })
}
