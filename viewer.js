import { studioMap, prepareSolitaire, floorShadow } from './studio.js'
import { setupAR } from './ar.js'
import { unlockModel } from './protected-model.js'
import { planMeasurements } from './measurements.js'

const catalog = new Map([
  ['solitaire', {
    code: 'solitaire', name: 'Solitaire', category: 'Game table', file: 'PlanSolitaire.glb',
    quickLook: 'PlanSolitaire.usdz', prepare: prepareSolitaire, round: true
  }],
  ['plan', {
    code: 'plan', name: 'Plan', category: 'Solitaire frame', file: 'PlanTableSolitaire.glb',
    quickLook: 'PlanTableSolitaire.usdz', prepare: prepareSolitaire, round: true,
    measurements: planMeasurements, framing: .79
  }],
  ['solitaireextension', {
    code: 'solitaireExtension', name: 'Solitaire Extension', category: 'Game table',
    file: 'SolitaireExtension.glb.enc', quickLook: 'SolitaireExtension.usdz.enc',
    prepare: prepareSolitaire, protected: true, framing: .89, portraitOffset: .035
  }]
])

const T = AFRAME.THREE
const $ = selector => document.querySelector(selector)
const scene = $('a-scene')
const piece = $('#piece')
const input = $('#code')
const ar = $('#ar')
const feedback = $('#feedback')
const buttons = [...document.querySelectorAll('.views button')]
const portrait = matchMedia('(max-aspect-ratio: 1/1)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let active, shadow, dimensions, feedbackTimer, drawMeasurements
const pole = Math.PI / 2 - .001
const presets = [[.38, .52], [0, .08], [0, pole], [0, -pole]]
const view = { angle: 0, tilt: 0, zoom: 1 }
const target = { ...view }
const pointers = new Map()
const undersideLight = new T.DirectionalLight(0xfff8ef, 0)
undersideLight.position.set(-1, -3, 1)
let rotating = false
let immersive = false

function modal(title, ...lines) {
  $('#heading').textContent = title
  $('#message').replaceChildren(...lines.map(text => {
    const p = document.createElement('p')
    p.textContent = text
    return p
  }))
  $('#modal').showModal()
  return $('#message')
}

$('#close').onclick = () => $('#modal').close()
$('#modal').onclick = event => {
  const {left, top, right, bottom} = $('#modal').getBoundingClientRect()
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) $('#modal').close()
}
$('#instructions').onclick = () => modal('How to use',
  'Enter “solitaire” for the original table or “plan” for its frame. Use the eye beside the frame dimensions to hide or show measurements.',
  'Drag to rotate, including underneath the model. Pinch or scroll to zoom, or choose a thumbnail for perspective, front, top or bottom. The circular arrow resets the view.',
  'On a compatible phone, choose View in AR. Aim at a clear, well-lit floor and move your phone slowly to find a surface.')

function fullscreenIcon() {
  const full = !!document.fullscreenElement
  $('#full use').setAttribute('href', full ? '#shrink' : '#expand')
  $('#full').title = full ? 'Exit full screen' : 'Full screen'
  $('#full').setAttribute('aria-label', $('#full').title)
}
$('#full').hidden = !document.fullscreenEnabled
$('#full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { notify('Full screen is unavailable in this browser.', true) }
}
document.addEventListener('fullscreenchange', fullscreenIcon)

function notify(message, error = false) {
  clearTimeout(feedbackTimer)
  feedback.textContent = message
  feedback.hidden = false
  feedback.classList.toggle('error', error)
  feedbackTimer = setTimeout(() => { feedback.hidden = true }, 4000)
}

function setField(password = false) {
  input.type = password ? 'password' : 'text'
  input.value = password ? '' : active.code
  input.placeholder = password ? 'Enter password' : 'Enter code'
  $('label[for=code]').textContent = password ? 'Password' : 'Model code'
  input.removeAttribute('aria-invalid')
  feedback.hidden = true
}

function disposeModel(model) {
  const resources = new Set()
  model?.traverse(mesh => {
    if (!mesh.isMesh) return
    resources.add(mesh.geometry)
    resources.add(mesh.material)
    for (const value of Object.values(mesh.material)) if (value?.isTexture) resources.add(value)
  })
  for (const resource of resources) resource.dispose()
}

function loadModel(item) {
  if (active === item && !ar.disabled) {
    setField()
    preset(0)
    notify(item.name + ' loaded')
    return
  }
  if (active !== item) active?.release?.()
  disposeModel(piece.getObject3D('mesh'))
  active = item
  setField()
  dimensions = null
  drawMeasurements = null
  $('#measure').hidden = true
  $('#measurements').setAttribute('hidden', '')
  autoRotate(false)
  piece.object3D.rotation.set(0, 0, 0)
  buttons.forEach(button => button.replaceChildren())
  $('h1').textContent = item.name
  $('h1').classList.toggle('long', item.name.length > 10)
  document.title = item.name + ' · Meubles'
  $('#category').textContent = item.category
  $('#dimensions').textContent = ''
  ar.disabled = true
  $('#loading').hidden = false
  $('#loading').textContent = 'Loading model…'
  piece.object3D.visible = false
  if (shadow) {
    shadow.removeFromParent()
    shadow.material.map.dispose()
    shadow.geometry.dispose()
    shadow.material.dispose()
    shadow = null
  }
  piece.setAttribute('gltf-model', 'url(' + item.file + ')')
}

input.onfocus = () => input.select()
input.onkeydown = event => {
  if (event.key === 'Escape' && !input.readOnly) {
    setField()
    input.blur()
  }
}
input.oninput = () => {
  feedback.hidden = true
  input.removeAttribute('aria-invalid')
  // Keep public model identifiers readable and mask direct password entry.
  const prefix = input.value.trim().toLowerCase()
  if (input.type === 'text' && ![...catalog.keys()].some(code => code.startsWith(prefix))) {
    input.type = 'password'
  }
}
$('#lookup').onsubmit = async event => {
  event.preventDefault()
  if (input.readOnly || immersive) return
  const value = input.value.trim()
  const item = catalog.get(value.toLowerCase())
  if (!value) {
    notify(input.type === 'password' ? 'Enter the model password.' : 'Enter a model code.', true)
    return
  }
  if (item && (!item.protected || active.code === item.code)) {
    input.blur()
    return loadModel(item.protected ? active : item)
  }
  if (item?.protected) {
    setField(true)
    input.focus()
    return
  }

  // The field accepts a password directly as well as a shared model identifier.
  input.type = 'password'
  input.readOnly = true
  $('#lookup button').disabled = true
  ar.disabled = true
  notify('Checking password…')
  try {
    const unlocked = await unlockModel(catalog.get('solitaireextension'), value)
    input.blur()
    loadModel(unlocked)
  } catch (error) {
    input.setAttribute('aria-invalid', 'true')
    notify(error.name === 'OperationError' ? 'Unknown code or incorrect password.' :
      'Could not open this model. Check your connection and retry.', true)
    input.value = ''
    ar.disabled = !dimensions
  } finally {
    input.readOnly = false
    $('#lookup button').disabled = false
  }
}

function autoRotate(on) {
  rotating = on
  $('#rotate').setAttribute('aria-pressed', String(on))
}
function selected(index) {
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)))
}
function preset(index) {
  autoRotate(false)
  const [angle, tilt] = presets[index]
  const delta = angle - view.angle
  target.angle = view.angle + Math.atan2(Math.sin(delta), Math.cos(delta))
  target.tilt = tilt
  setZoom(1)
  selected(index)
}
function setZoom(value) {
  target.zoom = T.MathUtils.clamp(value, .58, 2.45)
  $('#in').disabled = target.zoom >= 2.45
  $('#out').disabled = target.zoom <= .58
}

buttons.forEach((button, i) => { button.onclick = () => preset(i) })
$('#rotate').onclick = () => { autoRotate(!rotating); selected(-1) }
$('#home').onclick = () => preset(0)
$('#out').onclick = () => setZoom(target.zoom / 1.18)
$('#in').onclick = () => setZoom(target.zoom * 1.18)
function toggleMeasurements(show) {
  const control = $('#measure')
  control.setAttribute('aria-pressed', String(show))
  control.title = show ? 'Hide measurements' : 'Show measurements'
  control.setAttribute('aria-label', control.title)
  $('#measurements').toggleAttribute('hidden', !show)
}
$('#measure').onclick = () => toggleMeasurements($('#measure').getAttribute('aria-pressed') !== 'true')

function gestures(canvas) {
  const distance = () => {
    const [a, b] = pointers.values()
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  }
  canvas.addEventListener('pointerdown', e => {
    if (immersive || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, e)
    autoRotate(false)
  })
  canvas.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const pinch = pointers.size === 2 ? distance() : 0
    pointers.set(e.pointerId, e)
    if (pinch) return setZoom(target.zoom * distance() / pinch)
    if (pointers.size !== 1) return
    target.angle += (e.clientX - prev.clientX) * .009
    target.tilt = T.MathUtils.clamp(target.tilt + (e.clientY - prev.clientY) * .007, -pole, pole)
    selected(-1)
  })
  canvas.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId))
  canvas.addEventListener('wheel', e => {
    if (immersive) return
    e.preventDefault()
    setZoom(target.zoom * Math.exp(-T.MathUtils.clamp(e.deltaY * (e.deltaMode ? .035 : .0015), -.3, .3)))
  }, { passive: false })
}

function previewLighting(camera) {
  shadow.visible = camera.position.y > 0
  undersideLight.intensity = 1.65 * T.MathUtils.smoothstep(-camera.position.y / dimensions.y, 0, 1)
}

function frameCamera() {
  const camera = scene.camera
  const w = innerWidth, h = innerHeight
  const tall = portrait.matches
  const framing = active.framing ?? 1
  const width = tall ? Math.min(w * .86, h * .405) * framing :
    Math.min(w * .5 * framing, h * (active.measurements ? .49 : .65))
  const span = Math.max(dimensions.x, dimensions.z, dimensions.y)
  const distance = span * h / (width * 2 * Math.tan(camera.fov * Math.PI / 360))
  const focus = dimensions.y * .54
  camera.position.set(0, focus + distance * Math.sin(view.tilt), distance * Math.cos(view.tilt))
  camera.lookAt(0, focus, 0)
  camera.zoom = view.zoom
  camera.setViewOffset(w, h, tall ? w * (active.portraitOffset ?? 0) : -w * .132, tall ? -h * .07 : 0, w, h)
  piece.object3D.rotation.y = view.angle
  previewLighting(camera)
  if (drawMeasurements && !$('#measurements').hasAttribute('hidden')) {
    camera.updateMatrixWorld()
    drawMeasurements(camera, w, h)
  }
}

function tick(time, dt) {
  if (!dimensions || immersive) return
  if (rotating) target.angle += .00036 * Math.min(dt, 50)
  const amt = reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 75)
  for (const key of Object.keys(view)) view[key] += (target[key] - view[key]) * amt
  frameCamera()
}

// Capture previews with the same renderer, lighting and materials as the main view.
function thumbnails() {
  const renderer = scene.renderer
  const size = renderer.getSize(new T.Vector2())
  const camera = new T.PerspectiveCamera(26, 1.15, .02, 100)
  const span = Math.max(dimensions.x, dimensions.z, dimensions.y)
  const distance = span * 2.57
  const focus = dimensions.y * .54
  renderer.setSize(230, 200, false)
  presets.forEach(([angle, tilt], i) => {
    camera.position.set(0, focus + distance * Math.sin(tilt), distance * Math.cos(tilt))
    camera.lookAt(0, focus, 0)
    piece.object3D.rotation.y = angle
    previewLighting(camera)
    renderer.render(scene.object3D, camera)
    const img = new Image()
    img.alt = ''
    img.src = renderer.domElement.toDataURL()
    buttons[i].replaceChildren(img)
  })
  renderer.setSize(size.x, size.y, false)
}

function initialize() {
  const world = scene.object3D
  world.environment = studioMap(scene.renderer)
  const key = new T.DirectionalLight(0xfff6e8, 2.15)
  key.position.set(-3, 5, 2)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, {left: -.85, right: .85, top: .85, bottom: -.85, near: .1, far: 10})
  key.shadow.normalBias = .002
  key.shadow.radius = 6
  scene.systems.shadow.setShadowMapEnabled(true)
  world.add(key, key.target, undersideLight)
  gestures(scene.canvas)
  const xr = setupAR(scene, piece.object3D, key, () => active, modal, value => {
    immersive = value
    pointers.clear()
    autoRotate(false)
    if (value) {
      shadow.visible = true
      undersideLight.intensity = 0
      $('#measurements').setAttribute('hidden', '')
      scene.camera.clearViewOffset()
      scene.camera.zoom = 1
      scene.camera.position.set(0, 0, 0)
      scene.camera.quaternion.identity()
    } else {
      scene.camera.fov = $('#camera').getAttribute('camera').fov
      piece.object3D.position.set(0, 0, 0)
      piece.object3D.visible = true
      if (drawMeasurements) toggleMeasurements($('#measure').getAttribute('aria-pressed') === 'true')
      frameCamera()
    }
  })
  scene.setAttribute('furniture-view', '')
  piece.addEventListener('model-loaded', e => {
    const model = e.detail.model
    active.prepare?.(model)
    model.traverse(mesh => {
      if (mesh.isMesh && !mesh.material.transparent) mesh.castShadow = mesh.receiveShadow = true
    })
    const bounds = new T.Box3().setFromObject(model, true)
    const center = bounds.getCenter(new T.Vector3())
    dimensions = bounds.getSize(new T.Vector3())
    model.position.sub(new T.Vector3(center.x, bounds.min.y, center.z))
    const [w, h, d] = dimensions.toArray().map(n => active.measurements ? Math.round(n * 1000) / 10 : Math.round(n * 100))
    $('#dimensions').textContent = (active.round ? 'Ø ' + w : w + ' × ' + d) + ' × H ' + h + ' cm'
    shadow = floorShadow(model, Math.max(dimensions.x, dimensions.z))
    if (active.measurements) {
      drawMeasurements = active.measurements(model, dimensions)
      $('#measure').hidden = false
      toggleMeasurements(true)
    }
    piece.object3D.add(shadow)
    piece.object3D.visible = true
    preset(0)
    Object.assign(view, target)
    thumbnails()
    frameCamera()
    $('#loading').hidden = true
    ar.disabled = input.readOnly
    ar.onclick = xr.start
  })
  piece.addEventListener('model-error', e => {
    if (e.detail.src !== active.file) return
    $('#loading').textContent = 'Could not load this model. Submit the code to retry.'
    piece.removeAttribute('gltf-model')
  })
  const code = new URLSearchParams(location.search).get('code') || 'solitaire'
  const requested = catalog.get(code.trim().toLowerCase())
  loadModel(requested && !requested.protected ? requested : catalog.get('solitaire'))
  if (requested?.protected) {
    setField(true)
    notify('Enter the password for ' + requested.name + '.')
  } else if (!requested) notify('Unknown model code.', true)
}

AFRAME.registerComponent('furniture-view', { tick })
if (scene.hasLoaded) initialize()
else scene.addEventListener('loaded', initialize, { once: true })
