const T = AFRAME.THREE

// A small room captured from the centre of the object. Only the reflections
// see the walls and light panels, so the canvas background stays transparent.
export function studioMap(renderer) {
  const room = new T.Scene()
  const panel = new T.PlaneGeometry()
  function wall(x, y, z, width, height, brightness, color = 0xfff9ef) {
    const material = new T.MeshBasicMaterial({ color, side: T.DoubleSide })
    material.color.multiplyScalar(brightness)
    const plane = new T.Mesh(panel, material)
    plane.position.set(x, y, z)
    plane.scale.set(width, height, 1)
    if (Math.abs(x) > Math.abs(z)) plane.rotation.y = Math.PI / 2
    if (x === 0 && z === 0) plane.rotation.x = Math.PI / 2
    room.add(plane)
  }
  wall(0, -1, 0, 12, 12, .43, 0xf0dfcf)
  wall(0, 3, 0, 12, 12, .88)
  wall(0, 0, -4, 9, 8, .38)
  wall(0, 0, 4, 9, 8, .13)
  wall(4, 0, 0, 9, 8, .36)
  wall(-4, 0, 0, 9, 8, .14)
  for (const z of [-1.25, 0, 1.25]) wall(-3.9, 1.15, z, 1.15, 3.6, 5.2, 0xfffefd)
  wall(3.9, 1.1, 1.5, 1.8, 3.5, 2.8)
  for (const x of [-.68, -.22]) wall(x, 1.7, -3.9, .39, 2.35, 2.5)
  wall(-1, .6, 3.9, 1, 2.2, 1.5)

  const generator = new T.PMREMGenerator(renderer)
  const map = generator.fromScene(room, .025, .02, 12)
  generator.dispose()
  panel.dispose()
  room.children.forEach(child => child.material.dispose())
  return map.texture
}

export function prepareSolitaire(model) {
  model.traverse(({material}) => {
    if (!material) return
    // The exported pane has the glTF defaults (opaque white metal).
    if (material.name === 'Cool glass') {
      material.color.set(0xd0e6e2)
      material.metalness = .9
      material.roughness = .11
      material.transparent = true
      material.depthWrite = false
      material.opacity = .17
      material.side = T.FrontSide
    }
    if (material.name === 'Colorful Marble') {
      material.roughness = .16
      material.specularIntensity = 1
    }
    if (material.name.startsWith('Tarnished Black Metal')) {
      material.roughness = .55
      material.envMapIntensity = 1.6
    }
  })
}

// Project the geometry onto the floor once. Low parts get tighter shadows
// than the raised tabletop. Keep the shadow attached during placement.
export function floorShadow(model, span) {
  const size = 768
  function surface() {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    return canvas.getContext('2d')
  }
  const floor = surface()
  const mask = surface()
  const point = new T.Vector3()
  const planeSize = span * 2.35
  const pixels = size / planeSize
  model.updateWorldMatrix(true, true)
  const meshes = []
  model.traverse(mesh => {
    if (!mesh.isMesh || mesh.material.transparent) return
    const {index, attributes} = mesh.geometry
    const v = attributes.position
    const points = []
    for (let i = 0; i < v.count; i++) {
      point.fromBufferAttribute(v, i).applyMatrix4(mesh.matrixWorld)
      points.push(point.clone())
    }
    meshes.push({points, index})
  })
  for (const [limit, shift, blur, opacity] of [[1.5, .42, 43, .22], [.38, .08, 23, .29], [.055, 0, 4, .58]]) {
    mask.clearRect(0, 0, size, size)
    mask.fillStyle = '#281c12'
    for (const {points, index} of meshes) {
      const count = index ? index.count : points.length
      for (let i = 0; i < count; i += 3) {
        const a = points[index ? index.getX(i) : i]
        const b = points[index ? index.getX(i + 1) : i + 1]
        const c = points[index ? index.getX(i + 2) : i + 2]
        if (Math.min(a.y, b.y, c.y) > limit * span) continue
        mask.beginPath()
        for (const p of [a, b, c]) {
          const y = Math.min(p.y, limit * span)
          mask.lineTo(size / 2 + (p.x + shift * y) * pixels, size / 2 + (p.z - shift * y * .45) * pixels)
        }
        mask.fill()
      }
    }
    floor.filter = 'blur(' + blur + 'px)'
    floor.globalAlpha = opacity
    floor.drawImage(mask.canvas, 0, 0)
  }
  const map = new T.CanvasTexture(floor.canvas)
  map.colorSpace = T.SRGBColorSpace
  const shadow = new T.Mesh(new T.PlaneGeometry(planeSize, planeSize),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.renderOrder = -1
  return shadow
}
