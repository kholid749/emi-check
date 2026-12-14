const plannerCodes = [
  "missing_physical_property",
  "invalid_physical_property",
  "unsupported_model",
  "invalid_excitation",
  "invalid_component_model",
  "invalid_board",
  "invalid_job",
  "planner_failed",
] as const

export type EmiErrorCode =
  | (typeof plannerCodes)[number]
  | "missing_stackup"
  | "invalid_stackup"
  | "conflicting_inputs"
  | "invalid_config"
  | "missing_environment"
  | "output_error"
  | "solver_failed"
  | "invalid_results"
  | "connectivity_failed"
  | "convergence_failed"
  | "invalid_comparison"
  | "invalid_arguments"

export interface EmiErrorData {
  error_type: EmiErrorCode
  message: string
  property_path?: string
  source_number?: number
  diagnostics?: string
  exit_code?: number
}

export class EmiError extends Error {
  constructor(
    public readonly errorData: EmiErrorData,
    options?: ErrorOptions,
  ) {
    super(errorData.message, options)
    this.name = "EmiError"
  }
}

export function failure(
  error_type: EmiErrorCode,
  message: string,
  property_path?: string,
) {
  return new EmiError({ error_type, message, property_path })
}

export function asEmiError(
  error: unknown,
  error_type: EmiErrorCode,
  property_path?: string,
) {
  if (error instanceof EmiError) return error
  return new EmiError(
    {
      error_type,
      property_path,
      message: error instanceof Error ? error.message : String(error),
    },
    { cause: error },
  )
}

export function reportError(error: unknown) {
  const { error_type, message, diagnostics } = asEmiError(
    error,
    "invalid_arguments",
  ).errorData
  console.error(`${error_type}: ${message}`)
  if (diagnostics) console.error(diagnostics)
  process.exitCode = 1
}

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
