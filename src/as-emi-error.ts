import { EmiError, type EmiErrorCode } from "./emi-error-types"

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
