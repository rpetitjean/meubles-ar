const T = AFRAME.THREE

// A dimension line in screen pixels so the text stays legible at any zoom.
function dimension(id, label) {
  const group = document.getElementById(id)
  const path = group.querySelector('path')
  group.querySelector('text').textContent = label
  return (start, end, gap, vertical = false) => {
    const length = vertical ? start.y - end.y : end.x - start.x
    const x = vertical ? Math.max(start.x, end.x) + gap : (start.x + end.x) / 2
    const y = vertical ? (start.y + end.y) / 2 : gap
    const visible = length > 79 && x > 15 && x < innerWidth - 15 && y > 15 && y < innerHeight - 15 &&
      (vertical || (start.x > 0 && end.x < innerWidth))
    group.style.display = visible ? '' : 'none'
    if (!visible) return
    const half = length / 2
    const a = vertical ? start.x - x : start.y - y
    const b = vertical ? end.x - x : end.y - y
    group.setAttribute('transform', `translate(${x} ${y}) rotate(${vertical ? -90 : 0})`)
    path.setAttribute('d', `M${-half} 0H${half}
      M${-half} ${-5 * Math.sign(a)}V${a - 3 * Math.sign(a)}
      M${half} ${-5 * Math.sign(b)}V${b - 3 * Math.sign(b)}`)
  }
}

export function planMeasurements(model, size) {
  const cm = metres => (metres * 100).toFixed(1) + ' cm'
  const overall = dimension('diameter', 'Ø ' + cm(size.x))
  const height = dimension('height', cm(size.y))
  const lower = new T.Box3().setFromObject(model.getObjectByName('StructureInférieure'), true)
  const lowerWidth = lower.max.x - lower.min.x
  const shelf = dimension('lower-diameter', 'Ø ' + cm(lowerWidth))
  const radius = size.x / 2
  const point = new T.Vector3()
  const controls = document.querySelector('.views')
  const header = document.querySelector('header')
  const toggle = document.getElementById('measure')
  let previous

  // Both rings are concentric. Project the diameter parallel to the screen
  // through their common axis, even as the legs rotate around it.
  return (camera, width, viewportHeight) => {
    const state = [camera.position.y, camera.position.z, camera.zoom, width, viewportHeight].join(',')
    if (previous === state) return
    previous = state
    function project(x, y, z = 0) {
      point.set(x, y, z).project(camera)
      return { x: (point.x + 1) * width / 2, y: (1 - point.y) * viewportHeight / 2 }
    }
    const margin = Math.min(34, Math.max(19, width * .025))
    const top = project(radius, size.y)
    const bottom = project(radius, 0)
    const edges = [0, size.y].flatMap(y => [project(0, y, -radius).y, project(0, y, radius).y])
    const topEdge = Math.min(...edges)
    const bottomEdge = Math.max(...edges)
    const lowerY = (lower.min.y + lower.max.y) / 2
    // Drop individual callouts before they cross the controls during zoom.
    const upperLimit = (width <= viewportHeight ? toggle : header).getBoundingClientRect().bottom + 13
    const lowerLimit = controls.getBoundingClientRect().top - 13
    const upperLine = Math.max(upperLimit, topEdge - margin)
    const lowerLine = Math.min(lowerLimit, bottomEdge + margin)
    overall(project(-radius, size.y), top, upperLine < topEdge - 11 ? upperLine : 0)
    shelf(project(-lowerWidth / 2, lowerY), project(lowerWidth / 2, lowerY), lowerLine > bottomEdge + 11 ? lowerLine : 0)
    height(bottom, top, margin, true)
  }
}
