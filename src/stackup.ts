import { pcb_stackup, type PcbStackup } from "circuit-json"
import { failure } from "./emi-error"

export function readStackup(data: any) {
  const elements = Array.isArray(data)
    ? data
    : (data?.circuitJson ?? data?.soup)
  if (!Array.isArray(elements))
    throw failure("invalid_board", "Expected Circuit JSON")
  const boards = elements.filter((e) => e?.type === "pcb_board")
  const board = boards[0]
  if (boards.length !== 1 || !board.pcb_board_id)
    throw failure(
      "invalid_board",
      "Expected one PCB board with an ID",
      "pcb_board",
    )
  const stacks = elements.filter(
    (e) => e?.type === "pcb_stackup" && e.pcb_board_id === board.pcb_board_id,
  )
  if (!stacks.length)
    throw failure(
      "missing_stackup",
      "PCB stackup is required for EMI simulation.",
      "pcb_stackup",
    )
  if (stacks.length !== 1)
    throw failure(
      "invalid_stackup",
      "Supply exactly one stackup for the board",
      "pcb_stackup",
    )
  const parsed = pcb_stackup.safeParse(stacks[0])
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const path = issue.path
      .map((key) => (typeof key === "number" ? `[${key}]` : "." + key))
      .join("")
    throw failure(
      "invalid_stackup",
      `pcb_stackup${path}: ${issue.message}`,
      "pcb_stackup" + path,
    )
  }
  const { layers } = parsed.data
  let copper = 0
  let dielectric = false
  for (const [i, layer] of layers.entries()) {
    const path = `pcb_stackup.layers[${i}]`
    if (layer?.layer_type === "soldermask") continue
    if (layer.layer_type === "dielectric") dielectric = true
    else {
      const expected =
        copper === 0
          ? "top"
          : copper === board.num_layers - 1
            ? "bottom"
            : "inner" + copper
      if (layer.layer !== expected || (copper && !dielectric))
        throw failure(
          "invalid_stackup",
          "Expected separated copper layers in board order",
          path,
        )
      copper++
      dielectric = false
    }
  }
  if (copper < 2 || copper !== board.num_layers)
    throw failure(
      "invalid_stackup",
      "Stackup copper count must match the board",
      "pcb_stackup.layers",
    )
  return layers
}

export function checkMaterial(
  layers: PcbStackup["layers"],
  model: {
    epsR?: number
    copper?: { model?: string; conductivitySm?: number; thicknessUm?: number }
  },
) {
  for (const [i, layer] of layers.entries()) {
    const path = `pcb_stackup.layers[${i}]`
    if (
      layer.layer_type === "dielectric" &&
      layer.relative_permittivity != null &&
      typeof model.epsR === "number" &&
      model.epsR >= 1 &&
      layer.relative_permittivity !== model.epsR
    )
      throw failure(
        "conflicting_inputs",
        "Stackup permittivity disagrees with model.epsR",
        path + ".relative_permittivity",
      )
    if (layer.layer_type === "copper" && model.copper?.model === "sheet") {
      const { conductivitySm, thicknessUm } = model.copper
      if (thicknessUm != null && layer.thickness !== thicknessUm / 1000)
        throw failure(
          "conflicting_inputs",
          "Copper thickness disagrees with the sheet model",
          path + ".thickness",
        )
      if (
        layer.electrical_conductivity_s_per_m != null &&
        conductivitySm != null &&
        layer.electrical_conductivity_s_per_m !== conductivitySm
      )
        throw failure(
          "conflicting_inputs",
          "Copper conductivity disagrees with the sheet model",
          path + ".electrical_conductivity_s_per_m",
        )
    }
  }
}
