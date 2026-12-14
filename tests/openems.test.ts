import fixture from "../examples/fixture.json"
import criteria from "../examples/comparison.json"
import { compareMeshes, probe } from "../src/convergence"
import { expect, test } from "bun:test"
import { type Field, fieldPeaks, summarize } from "../src/openems"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

const field: Field = {
  quantity: "E",
  file: "E.bin",
  components: 6,
  x: [1, 2],
  y: [3, 4],
  z: [5, 6],
  scale: 0.5,
  frames: [{ f: 1e8 }, { f: 5e8 }],
}
const data = new Int16Array(96)
data[5] = -3
data[5 + 5 * 8] = 4
data[48 + 2] = -10

test("combines complex vector components and decodes x-fastest positions per frequency", () => {
  expect(fieldPeaks(field, data)).toEqual([
    { frequencyHz: 1e8, peakMagnitude: 2.5, positionMm: [2, 3, 6] },
    { frequencyHz: 5e8, peakMagnitude: 5, positionMm: [1, 4, 5] },
  ])
})

test("rejects a truncated field volume", () => {
  expect(() => fieldPeaks(field, data.slice(1))).toThrow("volume")
})

const magneticField: Field = { ...field, quantity: "H", file: "H.bin" }
const completedLog =
  "RunFDTD: end-criteria of -40.00dB reached after 133988 timesteps (-40.08dB)"

async function summarizeFixture(
  log: string,
  fields = [field, magneticField],
  freq = [1e8, 5e8],
) {
  const dir = await mkdtemp(join(tmpdir(), "emi-fields-"))
  try {
    await Bun.write(join(dir, "plan.json"), "{}")
    await Bun.write(
      join(dir, "sim.json"),
      JSON.stringify({
        end_criteria_db: -40,
        dumps: ["E", "H"].map((quantity) => ({ quantity, freqs: [1e8, 5e8] })),
      }),
    )
    await Bun.write(join(dir, "solver.log"), log)
    for (const f of fields)
      await Bun.write(join(dir, f.file), new Uint8Array(data.buffer))
    await Bun.write(
      join(dir, "results.json"),
      JSON.stringify({
        fields: { 1: fields },
        runs: [{ seconds: 123 }],
        freq,
        s: { "1_1": { re: [0, 1.002], im: [0, 0] } },
        zin: { 1: { re: [50, 100], im: [0, 0] } },
      }),
    )
    return await summarize(dir)
  } finally {
    await rm(dir, { recursive: true })
  }
}

test("reports the timestep limit and solver warnings without claiming decay", async () => {
  const summary = await summarizeFixture(
    "Warning: Unused primitive\nWarning: Unused primitive\nRunFDTD: Warning: Max. number of timesteps was reached before the end-criteria\nTime for 50000 iterations with 273240.00 cells",
  )
  expect(summary).toMatchObject({
    iterations: 50000,
    solverCells: 273240,
    finalDecayDb: null,
    hitStepLimit: true,
    reachedDecayTarget: false,
    maxS11: 1.002,
    unusedPrimitives: 2,
    seconds: 123,
  })
})

test("rejects non-finite final decay even when openEMS reports success", async () => {
  const log =
    "RunFDTD: end-criteria of -40.00dB reached after 6513 timesteps (-nandB)"
  await expect(summarizeFixture(log)).rejects.toThrow("Non-finite")
})

test("rejects non-finite energy during a timestep", async () => {
  const log = "[@ 2s] Timestep: 4342 || Energy: ~  -nan (-  nandB)"
  await expect(summarizeFixture(log)).rejects.toThrow("Non-finite")
})

test("reports the final decay when the solver reaches the target", async () => {
  expect(await summarizeFixture(completedLog)).toMatchObject({
    finalDecayDb: -40.08,
    reachedDecayTarget: true,
  })
})

test("rejects an H volume missing a requested frequency", async () => {
  const incomplete = { ...magneticField, frames: [{ f: 1e8 }] }
  await expect(
    summarizeFixture(completedLog, [field, incomplete]),
  ).rejects.toThrow("frequencies")
})

test("rejects results missing the H volume", async () => {
  await expect(summarizeFixture(completedLog, [field])).rejects.toThrow(
    "Missing H",
  )
})

test.skipIf(!process.env.OPENEMS_GUI)(
  "plans independent local sources and selects a single full-board source from TSX",
  async () => {
    const { makeBoard } = await import("./board")
    const { simulateEmi } = await import("../src/openems")
    const dir = await mkdtemp(join(tmpdir(), "emi-plan-"))
    try {
      const board = join(dir, "board.json")
      const config = join(dir, "config.json")
      await Bun.write(board, JSON.stringify(await makeBoard()))
      const region = { minX: -6, maxX: 6, minY: -3, maxY: 3 }
      await Bun.write(
        config,
        JSON.stringify({
          ...fixture,
          paddingMm: 2,
          passiveRadiusMm: 5,
          meshRes: 0.3,
          maxTimesteps: 50000,
          fStopGHz: 6,
          freqsGHz: [1],
          sources: ["C1", "C2"].map((name) => ({
            components: {
              C1: name === "C1" ? "port" : "ideal",
              C2: name === "C2" ? "port" : "ideal",
            },
            pads: [name + ".pin1", name + ".pin2"],
            impedance: 50,
            region,
          })),
        }),
      )
      const local = await simulateEmi(
        board,
        config,
        "local",
        join(dir, "local"),
        { planOnly: true },
      )
      const full = await simulateEmi(board, config, "full", join(dir, "full"), {
        planOnly: true,
        sourceNumber: 2,
      })
      const auto = await simulateEmi(board, config, "auto", join(dir, "auto"), {
        planOnly: true,
      })
      expect(auto.jobs).toHaveLength(2)
      expect(auto.jobs[0].selection.region).not.toEqual(region)
      expect(auto.jobs[0].stats.region).toEqual(auto.jobs[0].selection.region)
      expect(auto.jobs[0].selection.fullBoard).toBe(true)
      expect(auto.jobs[1].stats.region).toEqual(full.jobs[0].stats.region)
      expect(local.jobs).toHaveLength(2)
      expect(full.jobs).toHaveLength(1)
      expect(full.jobs[0].job.pads).toEqual(local.jobs[1].job.pads)
      expect(full.jobs[0].stats.cells).toBeGreaterThan(
        local.jobs[1].stats.cells,
      )
      await expect(
        simulateEmi(board, config, "full", dir, { sourceNumber: 0 }),
      ).rejects.toThrow("Source number")
    } finally {
      await rm(dir, { recursive: true })
    }
  },
)

test.skipIf(!process.env.OPENEMS_GUI || !process.env.OPENEMS_PYTHON)(
  "the default CLI solves a full TSX board and rejects an incomplete solve",
  async () => {
    const { makeBoard } = await import("./board")
    const dir = await mkdtemp(join(tmpdir(), "emi-engine-"))
    try {
      const board = join(dir, "board.json")
      await Bun.write(board, JSON.stringify(await makeBoard()))
      async function run(maxTimesteps: number, meshRes = 0.4) {
        const output = join(dir, maxTimesteps + "-" + meshRes)
        const config = output + ".json"
        await Bun.write(
          config,
          JSON.stringify({
            ...fixture,
            meshRes,
            maxTimesteps,
          }),
        )
        const proc = Bun.spawn(
          [
            process.execPath,
            join(import.meta.dir, "../src/cli.ts"),
            board,
            "--config",
            config,
            "--out",
            output,
          ],
          { stderr: "pipe" },
        )
        const message = await new Response(proc.stderr).text()
        const code = await proc.exited
        const report = await Bun.file(join(output, "report.json")).json()
        return { code, message, report, output }
      }
      const solved = await run(50000)
      expect(solved.code, solved.message).toBe(0)
      expect(solved.report.mode).toBe("full")
      const job = solved.report.jobs[0]
      expect(job.reachedDecayTarget).toBe(true)
      expect(job.job.region).toBeNull()
      expect(job.peaks.map((p: { quantity: string }) => p.quantity)).toEqual([
        "E",
        "H",
      ])
      for (const field of job.peaks) {
        expect(field.samples).toHaveLength(3)
        for (const sample of field.samples)
          expect(sample.peakMagnitude).toBeGreaterThan(0)
      }
      const refined = await run(50000, 0.3)
      expect(refined.code, refined.message).toBe(0)
      const coarse = join(solved.output, "source-1")
      const fine = join(refined.output, "source-1")
      const comparison = await compareMeshes(coarse, fine, criteria)
      expect(comparison.samples).toHaveLength(3)
      expect(comparison.withinTolerance).toBe(true)
      for (const sample of comparison.samples)
        expect(sample.portHz).toBe(sample.fieldHz)
      await expect(compareMeshes(fine, coarse, criteria)).rejects.toThrow(
        "finer mesh",
      )
      const partial = await run(1500)
      expect(partial.code).toBe(1)
      expect(partial.message).toContain("convergence_failed: ")
      expect(partial.report.jobs[0].hitStepLimit).toBe(true)
    } finally {
      await rm(dir, { recursive: true })
    }
  },
  120000,
)

test("interpolates complex fields at a fixed physical position", () => {
  expect(probe(field, data, 0, [1.5, 3.5, 5.5])).toEqual([
    -3 / 16,
    0,
    0,
    0,
    0,
    4 / 16,
  ])
  expect(probe(field, data, 1, [1, 4, 5])).toEqual([-5, 0, 0, 0, 0, 0])
  expect(() => probe(field, data, 0, [1, 4, 7])).toThrow("outside")
})

test("a nearby port frequency cannot substitute for the requested sample", async () => {
  await expect(
    summarizeFixture(completedLog, undefined, [1.05e8, 5e8]),
  ).rejects.toThrow("exact port sample")
})

test("mesh comparison requires an explicit sampling plane and tolerances", async () => {
  await expect(
    compareMeshes("a", "b", { ...criteria, side: 1 }),
  ).rejects.toThrow("side")
  await expect(
    compareMeshes("a", "b", {
      ...criteria,
      tolerance: { ...criteria.tolerance, field: -1 },
    }),
  ).rejects.toThrow("tolerances")
})
