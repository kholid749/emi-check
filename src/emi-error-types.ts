export const plannerCodes = [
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
