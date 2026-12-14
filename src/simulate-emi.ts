import { asEmiError } from "./emi-error"
import { runSimulation } from "./run-simulation"

export async function simulateEmi(...args: Parameters<typeof runSimulation>) {
  return runSimulation(...args).catch((error) => {
    throw asEmiError(error, "output_error", args[3])
  })
}
