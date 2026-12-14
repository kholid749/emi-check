# Two-wire loop coupon

Run `bun export.tsx` from this directory, then `bun ../../src/cli.ts loop.circuit.json --config job.json --out ../../runs/loop` with the planner and Python environment in the main README. Use a fresh output directory.

**Assembly override** — Leave R1 empty. Its 1206 footprint is a two-contact probe landing. Fit only R2 (50 ohms, 1206). The impedance of the instrument replaces R1. There is no ground plane. The second top trace returns current. The 50 ohms describes the reference and load, not the characteristic impedance of the traces.

The job is an explicit numerical example. The material loss is synthetic. Replace it and the preset dimensions with supported fabrication data before attempting validation. Ideal metal and an ideal resistor exclude conductor loss and package parasitics.
