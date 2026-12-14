import { asEmiError } from "./as-emi-error"

export function reportError(error: unknown) {
  const { error_type, message, diagnostics } = asEmiError(
    error,
    "invalid_arguments",
  ).errorData
  console.error(`${error_type}: ${message}`)
  if (diagnostics) console.error(diagnostics)
  process.exitCode = 1
}
