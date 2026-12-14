import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { simulateEmi } from "../src"
import { makeBoard } from "./board"

test.skipIf(!process.env.OPENEMS_GUI)(
  "a TSX board and port alone cannot determine the dielectric or replace C1",
  async () => {
    const dir = await mkdtemp(join(tmpdir(), "emi-missing-model-"))
    try {
      const board = join(dir, "board.json")
      const config = join(dir, "config.json")
      await Bun.write(board, JSON.stringify(await makeBoard()))
      await Bun.write(
        config,
        JSON.stringify({
          meshRes: 0.4,
          fStopGHz: 6,
          freqsGHz: [1],
          maxTimesteps: 50000,
          sources: [{ pads: ["C1.pin1", "C1.pin2"], impedance: 50 }],
        }),
      )
      await expect(
        simulateEmi(board, config, "full", dir, { planOnly: true }),
      ).rejects.toThrow("model")
      expect(await Bun.file(join(dir, "source-1/sim.json")).exists()).toBe(
        false,
      )
    } finally {
      await rm(dir, { recursive: true })
    }
  },
)
