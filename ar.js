const T = AFRAME.THREE

// Keep the studio map until the device actually returns a room reflection.
// The WebGL cube belongs to the XR runtime, so detach it on session end.
async function roomLighting(session, renderer, world, key) {
  if (!session.requestLightProbe) return
  const gl = renderer.getContext()
  const format = session.preferredReflectionFormat || 'srgba8'
  if (format === 'rgba16f') gl.getExtension('OES_texture_half_float')
  const probe = await session.requestLightProbe({ reflectionFormat: format })
  if (renderer.xr.getSession() !== session) return
  const binding = renderer.xr.getBinding?.() || (window.XRWebGLBinding && new XRWebGLBinding(session, gl))
  const ambient = new T.LightProbe()
  world.add(ambient)
  const studio = world.environment
  const original = { color: key.color.clone(), intensity: key.intensity, position: key.position.clone() }
  const direction = new T.Vector3().copy(key.position).normalize()
  const cube = new T.WebGLCubeRenderTarget(16).texture
  cube.type = format === 'rgba16f' ? T.HalfFloatType : T.UnsignedByteType
  if (format === 'srgba8') cube.colorSpace = T.SRGBColorSpace
  function updateReflection() {
    if (!binding?.getReflectionCubeMap) return
    const map = binding.getReflectionCubeMap(probe)
    if (!map) return
    renderer.properties.get(cube).__webglTexture = map
    cube.needsPMREMUpdate = true
    world.environment = cube
  }
  function updateLight(_, frame) {
    if (renderer.xr.getSession() !== session) return
    const estimate = frame.getLightEstimate(probe)
    if (estimate) {
      ambient.sh.fromArray(estimate.sphericalHarmonicsCoefficients)
      ambient.intensity = Math.PI
      const {x, y, z} = estimate.primaryLightIntensity
      key.intensity = Math.max(x, y, z, .001)
      key.color.setRGB(x / key.intensity, y / key.intensity, z / key.intensity)
      direction.copy(estimate.primaryLightDirection)
      key.position.copy(key.target.position).addScaledVector(direction, 5)
    }
    session.requestAnimationFrame(updateLight)
  }
  session.addEventListener('end', () => {
    probe.removeEventListener('reflectionchange', updateReflection)
    world.environment = studio
    ambient.removeFromParent()
    renderer.properties.remove(cube)
    cube.dispose()
    key.color.copy(original.color)
    key.intensity = original.intensity
    key.position.copy(original.position)
  }, {once: true})
  probe.addEventListener('reflectionchange', updateReflection)
  session.requestAnimationFrame(updateLight)
}

function handoff(item, modal) {
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
  if (local || location.protocol !== 'https:') {
    const content = modal('View in your space',
      'This preview is local. For room placement, open the hosted viewer over HTTPS on a compatible phone.',
      'Use Chrome on an AR-capable Android phone or Safari on iPhone or iPad. Enter “' + item.code + '” and tap View in AR.')
    if (item.quickLook) {
      const link = document.createElement('a')
      link.href = item.quickLook
      link.download = item.quickLook
      link.textContent = 'Download ' + item.name + ' for Apple Quick Look'
      content.append(link)
    }
    return
  }
  const content = modal('View in your space',
    'Scan this code with a compatible phone. Open the link in Chrome on Android or Safari on iPhone, then tap View in AR.')
  const url = new URL(location.pathname, location.origin)
  url.searchParams.set('code', item.code)
  const qr = window.qrcode(0, 'M')
  qr.addData(url.href)
  qr.make()
  content.insertAdjacentHTML('beforeend', qr.createSvgTag({ scalable: true }))
}

export function setupAR(scene, piece, key, getItem, modal, setImmersive) {
  const { renderer, object3D: world } = scene
  const overlay = document.querySelector('#overlay')
  const guide = document.querySelector('#guide')
  const place = document.querySelector('#place')
  const reticle = new T.Mesh(new T.RingGeometry(.10, .113, 64),
    new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, toneMapped: false }))
  reticle.geometry.rotateX(-Math.PI / 2)
  reticle.visible = false
  world.add(reticle)
  let session, source, placed = false
  const up = new T.Vector3(0, 1, 0)
  const normal = new T.Vector3()

  function tracking(found) {
    reticle.visible = found
    place.disabled = !found
    guide.textContent = found ? 'Aim the ring at the floor' : 'Move slowly and point at the floor'
    place.textContent = 'Place here'
  }

  function placeHere() {
    if (!reticle.visible) return
    piece.position.copy(reticle.position)
    piece.visible = true
    key.position.sub(key.target.position).add(piece.position)
    key.target.position.copy(piece.position)
    reticle.visible = false
    placed = true
    guide.textContent = 'Walk around to see the table at actual size'
    place.textContent = 'Reposition'
    source?.cancel()
    source = null
  }

  function updateHit(_, frame) {
    if (frame.session !== session || placed || !source) return
    const space = renderer.xr.getReferenceSpace()
    const hit = frame.getHitTestResults(source).find(result => {
      const pose = result.getPose(space)
      return pose && normal.copy(up).applyQuaternion(pose.transform.orientation).y > .95
    })
    if (hit) reticle.position.copy(hit.getPose(space).transform.position)
    if (!!hit !== reticle.visible) tracking(!!hit)
    session.requestAnimationFrame(updateHit)
  }

  async function scan() {
    const current = session
    placed = false
    piece.visible = false
    tracking(false)
    try {
      const space = await current.requestReferenceSpace('viewer')
      const next = await current.requestHitTestSource({ space })
      if (current !== session) return
      source = next
      session.requestAnimationFrame(updateHit)
    } catch {
      if (current !== session) return
      await scene.exitVR()
      modal('Floor detection unavailable', 'Try an AR-capable browser with camera access enabled.')
    }
  }

  place.onclick = () => placed ? scan() : placeHere()
  overlay.addEventListener('beforexrselect', e => {
    if (e.target.closest('button')) e.preventDefault()
  })
  document.querySelector('#exit-ar').onclick = () => scene.exitVR()
  scene.addEventListener('enter-vr', () => {
    if (!scene.is('ar-mode')) return
    session = renderer.xr.getSession()
    setImmersive(true)
    overlay.classList.add('active')
    session.addEventListener('select', placeHere)
    roomLighting(session, renderer, world, key).catch(error => console.info('Using studio lighting.', error.message))
    scan()
  })
  scene.addEventListener('exit-vr', () => {
    if (!session) return
    session.removeEventListener('select', placeHere)
    session = source = null
    reticle.visible = false
    key.position.sub(key.target.position)
    key.target.position.set(0, 0, 0)
    overlay.classList.remove('active')
    setImmersive(false)
  })

  async function start() {
    const item = getItem()
    const link = document.createElement('a')
    if (item.prepareQuickLook && link.relList.supports?.('ar')) {
      // Keep the native Quick Look link as a user gesture after the download.
      const content = modal('Apple Quick Look', 'Preparing ' + item.name + ' for AR…')
      try {
        const url = await item.prepareQuickLook()
        if (item !== getItem() || !content.closest('dialog').open) return
        link.rel = 'ar'
        link.href = url + '#allowsContentScaling=0'
        link.className = 'primary launch'
        const icon = new Image()
        icon.src = 'mark.svg'
        icon.alt = ''
        link.append(icon, 'Open in AR')
        content.replaceChildren(link)
      } catch {
        content.textContent = 'Could not load the AR file. Close this window and try again.'
      }
      return
    }
    if (item.quickLook && link.relList.supports?.('ar')) {
      link.rel = 'ar'
      link.href = item.quickLook + '#allowsContentScaling=0'
      link.appendChild(new Image())
      document.body.append(link)
      link.click()
      link.remove()
      return
    }
    if (!AFRAME.utils.device.checkARSupport()) return handoff(item, modal)
    try {
      await scene.enterAR()
    } catch (error) {
      console.info(error.message)
      modal('Unable to start AR',
        'Allow camera and augmented reality access, then try again. Your device and browser must support WebXR floor detection.')
    }
  }
  return { start }
}
