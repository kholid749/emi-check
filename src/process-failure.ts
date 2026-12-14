import { EmiError, plannerCodes } from "./emi-error-types"

// Never infer error types from human-readable messages or tracebacks.
export function processFailure(
  stage: "planner_failed" | "solver_failed" | "connectivity_failed",
  source_number: number,
  exit_code: number,
  diagnostics: string,
) {
  const context = { source_number, exit_code }
  for (const line of diagnostics.trim().split("\n").reverse()) {
    try {
      const record = JSON.parse(
        line.startsWith("@@EVENT ") ? line.slice(8) : line,
      )
      if (
        stage === "solver_failed" &&
        record?.event === "error" &&
        typeof record.message === "string"
      )
        return new EmiError({
          ...context,
          error_type: stage,
          message: record.message,
          diagnostics,
        })
      const data = record?.errorData
      if (
        stage === "planner_failed" &&
        plannerCodes.includes(data?.error_type) &&
        typeof data.message === "string"
      )
        return new EmiError({
          ...context,
          error_type: data.error_type,
          message: data.message,
          property_path:
            typeof data.property_path === "string"
              ? data.property_path
              : undefined,
        })
    } catch {
      /* Plain-text diagnostic line. */
    }
  }
  return new EmiError({
    ...context,
    error_type: stage,
    message: `Source ${source_number} exited with status ${exit_code}`,
    diagnostics,
  })
}
