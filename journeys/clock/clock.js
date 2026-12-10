// A window that says how long it has been open, in seconds, in letters big enough to read in a scaled picture.
// Every thirtieth second it changes its mark and the width of its bar, so a reader can tell one half-minute from
// the next even where the digits are too small. It draws its own time: nothing of this machine is on the screen.
const where = new URLSearchParams(location.search)
const every = Number(where.get('every') ?? 30)
const seconds = document.querySelector('[data-field="seconds"]')
const mark = document.querySelector('[data-field="mark"]')
const bar = document.querySelector('[data-field="bar"]')
document.querySelector('[data-field="every"]').textContent = String(every)

const opened = performance.now()
let shown = -1

function draw() {
  const since = (performance.now() - opened) / 1000
  const tenths = Math.floor(since * 10)
  if (tenths !== shown) {
    shown = tenths
    seconds.textContent = (tenths / 10).toFixed(1)
    const which = Math.floor(since / every)
    mark.textContent = String(which)
    // The bar steps a tenth of the window wider with each mark, and starts over after ten.
    bar.style.width = `${((which % 10) + 1) * 10}%`
    document.title = `Clock ${(tenths / 10).toFixed(1)}`
  }
  requestAnimationFrame(draw)
}
requestAnimationFrame(draw)
