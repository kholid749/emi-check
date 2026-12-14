import { expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { processFailure } from "../src/emi-error"
import fixture from "../examples/fixture.json"
import { EmiError, simulateEmi } from "../src"
import { makeBoard } from "./board"

test("TSX without a stackup fails with the same code in the API and CLI", async () => {
  const dir = await mkdtemp(join(tmpdir(), "emi-errors-"))
  try {
    const board = join(dir, "board.json")
    const config = join(import.meta.dir, "../examples/fixture.json")
    await Bun.write(board, JSON.stringify(await makeBoard(false)))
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

test("rejects conflicting TSX dielectric data before launching the planner", async () => {
  const dir = await mkdtemp(join(tmpdir(), "emi-conflict-"))
  try {
    const board = join(dir, "board.json")
    const config = join(dir, "config.json")
    await Bun.write(board, JSON.stringify(await makeBoard()))
    await Bun.write(
      config,
      JSON.stringify({ ...fixture, model: { ...fixture.model, epsR: 3 } }),
    )
    const error = await simulateEmi(board, config, "full", dir).catch((e) => e)
    expect(error).toBeInstanceOf(EmiError)
    expect(error.errorData).toMatchObject({
      error_type: "conflicting_inputs",
      property_path: "pcb_stackup.layers[1].relative_permittivity",
    })
    expect(error.message).toBe(error.errorData.message)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test.skipIf(!process.env.OPENEMS_GUI)(
  "planner errors preserve the property path and source number",
  async () => {
    const dir = await mkdtemp(join(tmpdir(), "emi-planner-"))
    try {
      const board = join(dir, "board.json")
      const config = join(dir, "config.json")
      await Bun.write(board, JSON.stringify(await makeBoard()))
      await Bun.write(
        config,
        JSON.stringify({
          ...fixture,
          model: { ...fixture.model, dielectricConductivitySm: undefined },
        }),
      )
      await expect(
        simulateEmi(board, config, "full", dir),
      ).rejects.toMatchObject({
        errorData: {
          error_type: "missing_physical_property",
          property_path: "model.dielectricConductivitySm",
          source_number: 1,
          exit_code: 1,
        },
      })
      expect(await Bun.file(join(dir, "source-1/solver.log")).exists()).toBe(
        false,
      )
      const cli = Bun.spawnSync([
        process.execPath,
        join(import.meta.dir, "../src/cli.ts"),
        board,
        config,
        join(dir, "cli"),
      ])
      expect(cli.exitCode).toBe(1)
      expect(
        cli.stderr.toString().startsWith("missing_physical_property: "),
      ).toBe(true)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  },
)

test("preserves native events and opaque diagnostics without matching message wording", () => {
  for (const stage of ["planner_failed", "solver_failed"] as const) {
    const diagnostics = "bad input\n{malformed"
    expect(processFailure(stage, 2, 7, diagnostics).errorData).toMatchObject({
      error_type: stage,
      diagnostics,
      source_number: 2,
      exit_code: 7,
    })
  }
  const log =
    'traceback\n@@EVENT {"event":"error","error_type":"solver_failed","message":"native failure"}'
  expect(processFailure("solver_failed", 1, 1, log).errorData).toMatchObject({
    error_type: "solver_failed",
    message: "native failure",
    diagnostics: log,
  })
})
