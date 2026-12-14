import { EmiError, type EmiErrorCode } from "./emi-error-types"

export function failure(
  error_type: EmiErrorCode,
  message: string,
  property_path?: string,
) {
  return new EmiError({ error_type, message, property_path })
}
