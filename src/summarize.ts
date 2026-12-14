import { asEmiError } from "./emi-error"
import { readSummary } from "./read-summary"

export async function summarize(dir: string) {
  return readSummary(dir).catch((error) => {
    throw asEmiError(error, "invalid_results", dir)
  })
}
