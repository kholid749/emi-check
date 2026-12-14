# EMI Pipeline

Simulate a PCB's driven near-field response with openEMS. The CLI consumes routed Circuit JSON and an explicit simulation job. TSX designs must first be rendered to Circuit JSON. No active switching waveform, cable or load is inferred from a part number.

## Run the two-capacitor TSX fixture

Install Bun and an openEMS Python environment with CSXCAD, NumPy and h5py. Use the [headless planner](https://github.com/tscircuit/openems-gui/pull/8) pinned below. Older planners cannot acknowledge the model.

```sh
bun install --frozen-lockfile
git clone https://github.com/tscircuit/openems-gui.git ../openems-gui
git -C ../openems-gui checkout fe89c7365da94500f081296f93db66436405a1d1
export OPENEMS_GUI="$(cd ../openems-gui && pwd)"
export OPENEMS_PYTHON=/path/to/openems-engine/bin/python3
bun -e 'import {makeBoard} from "./tests/board"; await Bun.write("board.json", JSON.stringify(await makeBoard()))'
bun src/cli.ts board.json --config examples/fixture.json --out runs/plan --plan-only
bun src/cli.ts board.json --config examples/fixture.json --out runs/full
bun test
```

Use a fresh directory for each run. Planning checks every selected source before any solve. A plan contains no fields. The test suite skips native integration without the environment variables.

## Required inputs

[fixture.json](examples/fixture.json) describes a synthetic regression test. Its numbers have no authority for other boards. Supply the following from fabrication records, device data, measurements or an explicit numerical study. Document their origin and limitations in `model.basis`. The planner checks for a nonempty statement. It cannot verify your evidence.

* **Stackup** — `layerZMm` gives every copper elevation from top to bottom, strictly descending to zero. The first value sets substrate thickness. The headless model uses a single homogeneous dielectric with real `epsR` and constant `dielectricConductivitySm` in S/m. A loss tangent quoted at one frequency cannot determine broadband conductivity. Use this model only where you can support that approximation.
* **Conductors** — declare `copper.model` as `pec` for ideal metal or `sheet` with positive `thicknessUm` and `conductivitySm`. Vias require `viaModel` set to `pec-cylinder`. The connectivity audit requires PEC and labelled terminal nets. Supply explicit board dimensions, layers, trace widths and via geometry in Circuit JSON.
* **Source** — specify the two pad labels and positive impedance in ohms. The supported excitation is `gaussian-dc` from DC to `fStopGHz`. Supply one to three distinct `freqsGHz` inside the port sweep. The engine adds those exact frequencies to the `freqPoints` sweep from `portStartHz` to the band edge.
* **Components** — declare each populated footprint by name in `components`. Use `port` when the source replaces a two-pad part, `ideal` for a lumped R, L or C, `pads-only` for geometry without an electrical device model, and `outside` for footprints outside a cropped region. The fixture replaces C1 and retains C2. Unsupported ferrite ratings, incomplete passive models and importer warnings fail planning.
* **Numerics** — choose `meshRes` in mm, `cellsPerWavelength`, `substrateCells`, `boundary` (PML_8, MUR, PEC or PMC), `marginXY` and `marginZ` in mm, `fieldHeightMm`, `fieldStrideXY`, `endCriteriaDb`, `maxTimesteps` and `timestepFactor`. Set `uniformXY`, `snapPassives` and `verifyConnectivity` explicitly. Uniform spacing requires snapping. Record the basis for these choices and test sensitivity to refinement and boundary placement.

Full board is the default scope. Use `--source 2` to select one source. Source properties override global properties, replacing nested objects in full. Local mode requires a per-source rectangle in board mm. Auto mode requires `paddingMm` and `passiveRadiusMm` and keeps the whole board when net labels are missing. Inspect possible cuts in the plan. Cropping can open conductors.

The old NEMA17 configuration lacks a verified stackup and component models. Its ferrite rating alone cannot establish a broadband impedance. Supply supported models before attempting that board.

## Checking results

Each source directory holds its job, plan, solver input, log, raw results and field volumes. The incremental report records the peak complex vector magnitude anywhere in each volume, including the feed, with raw excitation scaling. Inspect unused primitives, reflection warnings and connectivity. A step-limited solve preserves its diagnostic report and exits unsuccessfully. These results cannot establish regulatory margins.

Run an otherwise identical job with a smaller meshRes and compare the two completed source directories.

```sh
bun src/convergence.ts runs/full/source-1 runs/fine/source-1 examples/comparison.json
```

The third argument is required. Specify the observation height above the top layer in mm, the number of points per side and acceptable relative errors for impedance and fields. The example criteria belong to the synthetic fixture. The command compares complex impedance and interpolated E/H vectors using the finer run as reference. It exits unsuccessfully outside tolerance. Passing demonstrates numerical agreement at the sampled points. Hardware accuracy requires independent validation.
