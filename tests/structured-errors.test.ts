import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { simulateEmi } from "../src"
import { makeBoard } from "./board"

test("TSX without a stackup fails with the same code in the API and CLI", async () => {
  const dir = await mkdtemp(join(tmpdir(), "emi-errors-"))
  try {
    const board = join(dir, "board.json")
    const config = join(import.meta.dir, "../examples/fixture.json")
    await Bun.write(board, JSON.stringify(await makeBoard()))
    const cli = Bun.spawnSync([
      process.execPath,
      join(import.meta.dir, "../src/cli.ts"),
      board,
      config,
      join(dir, "cli"),
      "--plan-only",
    ])
    expect(cli.exitCode).toBe(1)
    expect(cli.stderr.toString().startsWith("missing_stackup: ")).toBe(true)
    await expect(
      simulateEmi(board, config, "full", join(dir, "api"), { planOnly: true }),
    ).rejects.toMatchObject({
      name: "EmiError",
      errorData: {
        error_type: "missing_stackup",
        property_path: "pcb_stackup",
      },
    })
    expect(await Bun.file(join(dir, "api/source-1/job.json")).exists()).toBe(
      false,
    )
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
