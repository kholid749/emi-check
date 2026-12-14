import * as T from "three"
import { FontLoader } from "three/examples/jsm/loaders/FontLoader.js"
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js"
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js"
import face from "three/examples/fonts/helvetiker_bold.typeface.json"

const { geometry, comparison, portSamples, map } = LAB_DATA
const font = new FontLoader().parse(face)
const renderer = new T.WebGLRenderer({ antialias: true })
const canvas = renderer.domElement
document.body.append(canvas)
canvas.tabIndex = 0
renderer.setPixelRatio(Math.min(2, devicePixelRatio))
const scene = new T.Scene()
scene.background = new T.Color(0x081321)
const camera = new T.OrthographicCamera(-25, 25, 22, -22, 1, 200)
camera.position.z = 90
scene.add(new T.HemisphereLight(0xe4f4ff, 0x839bbc, 1.7))
for (const [x, y, z, p] of [
  [-25, 40, 48, 2.3],
  [28, -8, 10, 1.2],
]) {
  const light = new T.DirectionalLight(0xffffff, p)
  light.position.set(x, y, z)
  scene.add(light)
}
const mint = 0x54efc7,
  white = 0xedf6ff,
  gold = 0xffb54c,
  blue = 0x99bcd9,
  dark = 0x092235
function object(group, geo, x, y, z, color, metal = 0) {
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ color, metalness: metal, roughness: 0.42 }),
  )
  group.add(mesh)
  mesh.position.set(x, y, z)
  return mesh
}
function box(g, x, y, z, w, h, d, c, r = 0.08, m = 0) {
  return object(g, new RoundedBoxGeometry(w, h, d, 2, r), x, y, z, c, m)
}
function label(g, str, x, y, z, size, c = white, max = 46) {
  const geo = new TextGeometry(str, {
    font,
    size,
    depth: size * 0.18,
    curveSegments: 3,
    bevelEnabled: true,
    bevelThickness: size * 0.012,
    bevelSize: size * 0.009,
    bevelSegments: 1,
  })
  geo.center()
  geo.computeBoundingBox()
  const mesh = object(g, geo, x, y, z, c)
  mesh.scale.setScalar(
    Math.min(1, max / geo.boundingBox.getSize(new T.Vector3()).x),
  )
  mesh.rotation.x = -0.22
  return mesh
}
const board = geometry.find((e) => e.type === "pcb_board")
const pads = geometry.filter((e) => e.type === "pcb_smtpad")
const root = new T.Group(),
  pcb = new T.Group(),
  overlay = new T.Group()
scene.add(root, overlay)
root.add(pcb)
for (let i = -11; i <= 11; i++)
  for (let j = -5; j <= 5; j++)
    object(scene, new T.CircleGeometry(0.045, 6), 2 * i, 2 * j, -30, 0x24425c)
const { width: w, height: h, thickness: d } = board
box(pcb, 0, 0, -d / 2, w, h, d, 0x17655f, 0.18)
box(pcb, 0, 0, -d + 0.08, w, h, 0.09, 0x082e32)
box(pcb, 0, 0, -0.02, w, h, 0.1, 0x087d70)
for (const t of geometry.filter((e) => e.type === "pcb_trace")) {
  const [a, b] = t.route
  box(
    pcb,
    (a.x + b.x) / 2,
    a.y,
    0.08,
    b.x - a.x,
    a.width,
    0.11,
    0xeb933a,
    0.04,
    0.32,
  )
}
for (const p of pads)
  box(pcb, p.x, p.y, 0.13, p.width, p.height, 0.2, gold, 0.06, 0.35)
const left = Math.min(...pads.map((p) => p.x)),
  right = Math.max(...pads.map((p) => p.x))
for (const [x, str] of [
  [left, "R1"],
  [right, "R2"],
]) {
  label(pcb, str, x, 3.3, 0.14, 0.94)
  for (const s of [-1, 1])
    box(pcb, x + s * 1.14, 0, 0.1, 0.09, 1.8, 0.08, white)
}
label(pcb, "LOOP   /   01", 0, 6.7, 0.15, 1.12)
label(pcb, "26 mm", 0, -5.8, 0.15, 0.96)
for (const s of [-1, 1]) {
  box(pcb, s * 8.5, -5.8, 0.12, 9, 0.06, 0.05, white)
  box(pcb, s * 13, -5.8, 0.12, 0.08, 0.85, 0.05, white)
}
const load = new T.Group()
pcb.add(load)
box(load, right, 0, 0.61, 1.65, 3.2, 0.76, 0x162234, 0.12)
for (const s of [-1, 1])
  box(load, right, s * 1.27, 0.63, 1.72, 0.69, 0.84, 0xb8c5cd, 0.1, 0.48)
label(load, "500", right, 0, 1.08, 0.47).rotation.z = Math.PI / 2
const probe = new T.Group()
pcb.add(probe)
for (const pad of pads.filter((p) => p.x === left)) {
  box(probe, left, pad.y, 1.42, 0.39, 0.39, 2.4, gold)
  box(probe, left, pad.y, 3, 0.71, 0.71, 1.8, 0xb2c9dc)
}
box(probe, left, 0, 4.5, 2.1, 4.4, 2.4, 0x253649, 0.32)
for (let i = 0; i < 7; i++)
  object(
    probe,
    new T.CylinderGeometry(
      i === 6 ? 0.63 : 1.02,
      i === 6 ? 0.63 : 1.02,
      i === 6 ? 2 : 0.53,
      24,
    ),
    left,
    0,
    i === 6 ? 9.6 : 5.7 + i * 0.5,
    i === 6 ? 0x283c55 : i % 2 ? 0xb88135 : gold,
    0.35,
  ).rotation.x = Math.PI / 2
const field = new T.InstancedMesh(
  new T.BoxGeometry(0.66, 0.66, 1),
  new T.MeshStandardMaterial(),
  map[0].length,
)
pcb.add(field)
const scanner = new T.Group()
pcb.add(scanner)
object(scanner, new T.TorusGeometry(1.12, 0.15, 10, 40), 0, 0, 2, gold)
box(scanner, 0, 1.1, 4.7, 0.55, 0.55, 5.4, 0xacbbc8)
box(scanner, 0, 1.1, 7.3, 1.2, 1.2, 2.8, 0x2775bc)
let step = 0,
  index = 1,
  angle = -0.22,
  tilt = -0.87,
  zoom = 1,
  measurement,
  problem
const steps = [
  [
    "The loop coupon",
    "Two top traces carry the signal and return.",
    "36 x 18 mm   /   Drag to rotate",
  ],
  [
    "Fit the load",
    "Solder a 50 ohm resistor at R2.",
    "Leave both R1 pads empty for the probe.",
  ],
  [
    "Connect the analyzer",
    "Calibrate a 50 ohm VNA at the probe tips.",
    "Contact R1 and record complex impedance.",
  ],
  ["Check the mesh", "Compare 0.4 and 0.3 mm openEMS meshes.", ""],
  [
    "Map the magnetic field",
    "Relative normal H field at 2 mm above the copper.",
    "",
  ],
  [
    "Scan the board",
    "Keep the loop parallel to the board at 2 mm.",
    "Scan at the same drive level and frequency.",
  ],
  ["Compare impedance", "Import calibrated VNA data in ohms.", ""],
]
let buttons = []
function key(x, y, width, text, action, bright = false, disabled = false) {
  const button = box(
    overlay,
    x,
    y,
    1,
    width,
    3.45,
    0.72,
    disabled ? 0x132437 : bright ? mint : 0x274561,
    0.46,
  )
  label(
    overlay,
    text,
    x,
    y,
    1.55,
    0.94,
    disabled ? 0x638197 : bright ? dark : white,
    width - 1.3,
  )
  if (!disabled) buttons.push({ button, action })
}
function draw() {
  root.rotation.set(tilt, 0, angle, "XYZ")
  root.scale.setScalar(zoom)
  renderer.render(scene, camera)
}
function move(i) {
  step = Math.min(steps.length - 1, Math.max(0, i))
  zoom = step === 2 || step === 5 ? 0.88 : 1
  tilt = step === 4 ? -0.98 : -0.87
  angle = step === 1 ? 0.22 : -0.22
  animate()
  refresh()
}
function refresh() {
  for (const obj of overlay.children) {
    obj.geometry.dispose()
    obj.material.dispose()
  }
  overlay.clear()
  buttons = []
  const [title, a, b] = steps[step]
  const row = comparison.samples[index]
  const mhz = row.fieldHz / 1e6
  const z = portSamples[index].impedanceOhm
  label(overlay, "EMI    /    LOOP LAB", -16, 19.9, 1, 0.93, mint)
  label(overlay, "0" + (step + 1) + "   /   07", 19, 19.9, 1, 0.96, blue)
  for (let i = 0; i < 7; i++)
    box(
      overlay,
      (i - 3) * 6.4,
      18.1,
      0,
      6,
      0.15,
      0.12,
      i <= step ? mint : 0x233c53,
    )
  label(overlay, title, 0, 14.9, 1, 2.16)
  root.position.y = step === 2 || step === 5 ? 0.8 : 1.4
  load.visible = step > 0
  probe.visible = step === 2 || step === 5
  field.visible = step === 4
  scanner.visible = step === 5
  if (field.visible) {
    const max = Math.max(...map[index].map((p) => p[2]))
    map[index].forEach(([x, y, v], i) => {
      const t = v / max,
        height = 0.08 + 4 * t
      field.setMatrixAt(
        i,
        new T.Matrix4()
          .makeScale(1, 1, height)
          .setPosition(x, y, 2 + height / 2),
      )
      field.setColorAt(
        i,
        new T.Color(0x155da2)
          .lerp(new T.Color(mint), Math.min(1, t * 2))
          .lerp(new T.Color(gold), Math.max(0, 2 * t - 1)),
      )
    })
    field.instanceMatrix.needsUpdate = field.instanceColor.needsUpdate = true
  }
  const pct = (x) => (x * 100).toFixed(3) + "%"
  let line1 = a,
    line2 = b
  if (step === 3) {
    line2 =
      "Z  " +
      pct(row.impedanceError) +
      "     E  " +
      pct(row.eError) +
      "     H  " +
      pct(row.hError)
  }
  if (step === 4) line2 = "openEMS   /   Gold marks the peak"
  if (step === 6) {
    line1 =
      "Model   " +
      z.re.toFixed(2) +
      (z.im < 0 ? " - j" : " + j") +
      Math.abs(z.im).toFixed(2) +
      " ohm"
    line2 = problem || "No measurements yet"
    if (measurement) {
      const [re, im] = measurement.get(row.fieldHz)
      line2 =
        "VNA   " +
        re.toFixed(2) +
        (im < 0 ? " - j" : " + j") +
        Math.abs(im).toFixed(2) +
        "    /    Difference  " +
        Math.hypot(re - z.re, im - z.im).toFixed(2) +
        " ohm"
    }
  }
  label(overlay, line1, 0, -10.3, 1, 1.16, white, 45)
  label(
    overlay,
    line2,
    0,
    -12.85,
    1,
    1.05,
    step === 3 || step === 6 ? gold : blue,
    45,
  )
  if (step >= 3)
    key(step === 6 ? -9 : 0, -16.15, 16, mhz + " MHz   >", () => {
      index = (index + 1) % map.length
      refresh()
    })
  if (step === 6) key(9, -16.15, 16, "Load CSV", importCSV)
  key(-15, -20, 14, "<  Previous", () => move(step - 1), false, step === 0)
  key(
    15,
    -20,
    14,
    step === 6 ? "Restart" : "Next  >",
    () => move((step + 1) % 7),
    true,
  )
  canvas.setAttribute(
    "aria-label",
    [title, line1, line2, "Use arrow keys for steps and F for frequency."].join(
      ". ",
    ),
  )
  draw()
}
function importCSV() {
  const file = document.createElement("input")
  file.type = "file"
  file.accept = ".csv"
  file.onchange = async () => {
    const rows = (await file.files[0].text()).trim().split(/\r?\n/)
    const values = new Map()
    measurement = null
    problem = "Use frequency_hz,re_ohm,im_ohm"
    if (rows.shift()?.trim() === "frequency_hz,re_ohm,im_ohm") {
      for (const line of rows) {
        const parts = line.split(",")
        const [f, r, i] = parts.map(Number)
        if (
          parts.length !== 3 ||
          parts.some((s) => !s.trim() || !Number.isFinite(Number(s))) ||
          values.has(f) ||
          f <= 0
        )
          return refresh()
        values.set(f, [r, i])
      }
      problem = "Include 100, 500 and 1000 MHz in Hz"
      if (comparison.samples.every((s) => values.has(s.fieldHz))) {
        measurement = values
        problem = null
      }
    }
    refresh()
  }
  file.click()
}
const ray = new T.Raycaster()
function hit(e) {
  const b = canvas.getBoundingClientRect()
  ray.setFromCamera(
    new T.Vector2(
      (2 * (e.clientX - b.left)) / b.width - 1,
      1 - (2 * (e.clientY - b.top)) / b.height,
    ),
    camera,
  )
  return buttons.find((k) => ray.intersectObject(k.button).length)
}
let animation
function animate() {
  cancelAnimationFrame(animation)
  load.position.z = probe.position.z = scanner.position.x = 0
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
  const start = performance.now()
  function update(time) {
    const t = (time - start) / 1000
    if (step === 5) scanner.position.x = 9 * Math.sin(t * 1.4)
    else if (step === 1 || step === 2)
      (step === 1 ? load : probe).position.z = 4 * Math.max(0, 1 - t) ** 2
    else return
    draw()
    if (step === 5 || t < 1) animation = requestAnimationFrame(update)
  }
  animation = requestAnimationFrame(update)
}
let drag
canvas.onpointerdown = (e) => {
  canvas.focus()
  const key = hit(e)
  if (key) return key.action()
  canvas.setPointerCapture(e.pointerId)
  drag = [e.clientX, e.clientY, angle, tilt]
}
canvas.onpointermove = (e) => {
  canvas.style.cursor = drag ? "grabbing" : hit(e) ? "pointer" : "grab"
  if (!drag) return
  angle = drag[2] + (e.clientX - drag[0]) * 0.009
  tilt = drag[3] - (e.clientY - drag[1]) * 0.009
  draw()
}
canvas.onlostpointercapture = () => {
  drag = null
}
canvas.ondblclick = () => move(step)
window.onkeydown = (e) => {
  if (e.key === "ArrowRight") move(step + 1)
  if (e.key === "ArrowLeft") move(step - 1)
  if (e.key === "f") {
    index = (index + 1) % map.length
    refresh()
  }
  if (e.key === "Home") move(0)
}
function resize() {
  const width = document.body.clientWidth
  const size =
    location.protocol === "file:" ? Math.min(width, innerHeight / 0.88) : width
  canvas.style.width = size + "px"
  canvas.style.margin = "auto"
  renderer.setSize(size, Math.round(size * 0.88), false)
  draw()
}
window.onresize = resize
resize()
move(0)
