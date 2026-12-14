import { mkdir, open } from "node:fs/promises"
import { join, resolve } from "node:path"
import { isDeepStrictEqual } from "node:util"
import { summarize } from "./summarize"

export async function simulateEmi(
  board: string,
  config: string,
  mode: string,
  output: string,
  {
    planOnly = false,
    sourceNumber,
  }: { planOnly?: boolean; sourceNumber?: number } = {},
) {
  if (mode !== "local" && mode !== "full" && mode !== "auto")
    throw new Error("Choose auto, local or full mode")
  const root = process.env.OPENEMS_GUI
  if (!root) throw new Error("Set OPENEMS_GUI to the openems-gui checkout")
  const { sources, ...settings } = await Bun.file(config).json()
  if (!Array.isArray(sources) || !sources.length)
    throw new Error("Expected at least one source")
  if (
    sourceNumber !== undefined &&
    (!Number.isSafeInteger(sourceNumber) ||
      sourceNumber < 1 ||
      sourceNumber > sources.length)
  )
    throw new Error("Source number must be between 1 and " + sources.length)
  const plans = []
  const out = resolve(output)
  await mkdir(out, { recursive: true })
  if (await Bun.file(join(out, "report.json")).exists())
    throw new Error(
      "Use a new output directory to preserve the previous report",
    )
  const jobs = []
  const metadata = {
    engine: "openEMS",
    mode,
    planOnly,
    expectedJobs: sourceNumber === undefined ? sources.length : 1,
  }
  for (const [i, source] of sources.entries()) {
    if (sourceNumber !== undefined && i + 1 !== sourceNumber) continue
    if (mode === "local" && !source.region)
      throw new Error("Local jobs require region bounds")
    const dir = join(out, `source-${i + 1}`)
    await mkdir(dir)
    const spec = join(dir, "job.json")
    const job = {
      ...settings,
      ...source,
      region: mode === "full" ? null : mode === "auto" ? "auto" : source.region,
    }
    if (!job.model) throw new Error("Supply model for source " + (i + 1))
    if (!job.components)
      throw new Error("Supply components for source " + (i + 1))
    await Bun.write(spec, JSON.stringify(job, null, 2))
    const planner = Bun.spawn(
      [
        process.execPath,
        join(root, "scripts/plan-fields.ts"),
        board,
        spec,
        dir,
      ],
      { stderr: "pipe", stdout: "inherit" },
    )
    const diagnostics = await new Response(planner.stderr).text()
    if (await planner.exited)
      throw new Error(`Planning failed for ${dir}\n${diagnostics}`)
    if (diagnostics) console.error(diagnostics)
    const plan = await Bun.file(join(dir, "plan.json")).json()
    if (
      !isDeepStrictEqual(plan.model, job.model) ||
      !isDeepStrictEqual(plan.components, job.components)
    )
      throw new Error(
        "Planner did not confirm model and components. Check OPENEMS_GUI revision.",
      )
    plans.push({ dir, job, plan })
  }
  // Check every selected source before starting a potentially expensive solve.
  for (const { dir, job, plan } of plans) {
    let result = plan
    if (!planOnly) {
      const log = join(dir, "solver.log")
      console.error(`Solving ${dir} (${result.stats.cells} cells). See ${log}`)
      const file = await open(log, "wx")
      try {
        const solver = Bun.spawn(
          [
            process.env.OPENEMS_PYTHON || "python3",
            join(root, "engine/run_sim.py"),
            dir,
          ],
          { stdout: file.fd, stderr: file.fd },
        )
        if (await solver.exited) throw new Error(`openEMS failed. See ${log}`)
      } finally {
        await file.close()
      }
      result = await summarize(dir)
      if (job.verifyConnectivity) {
        const audit = Bun.spawn(
          [
            process.execPath,
            join(root, "scripts/check-returns.ts"),
            board,
            dir,
          ],
          {
            stdout: "inherit",
            stderr: "inherit",
          },
        )
        const code = await audit.exited
        result.connectivity = await Bun.file(
          join(dir, "connectivity.json"),
        ).json()
        if (code && result.connectivity.passed)
          throw new Error("Connectivity audit failed")
      }
    }
    jobs.push({ dir, job, ...result })
    await Bun.write(
      join(out, "report.json"),
      JSON.stringify({ ...metadata, jobs }, null, 2),
    )
    if (!planOnly && job.verifyConnectivity && !result.connectivity?.passed)
      throw new Error(
        `Open or bridged terminal nets. Review ${dir}/connectivity.json`,
      )
    if (!planOnly && !result.reachedDecayTarget)
      throw new Error(
        `Solver did not reach the decay target. Partial results saved in ${dir}`,
      )
  }
  return { ...metadata, jobs }
}
