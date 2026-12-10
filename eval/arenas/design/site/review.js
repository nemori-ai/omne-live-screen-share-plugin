// Shows one screen of a public set of mobile interfaces, with what people scored it and what it is made of.
const where = new URLSearchParams(location.search)
const screen = where.get('screen') ?? ''

const put = (field, words) => {
  document.querySelector(`[data-field="${field}"]`).textContent = words
}

async function main() {
  const all = await (await fetch('screens/screens.json')).json()
  const one = all[screen]
  if (one === undefined) {
    document.body.innerHTML = '<p style="padding:28px">No such screen.</p>'
    return
  }
  put('id', screen)
  put('task', one.ratings[0].task.trim())
  document.querySelector('[data-field="screen"]').src = `screens/${screen}.png`
  document.title = `Design review — screen ${screen}`
  const body = document.querySelector('[data-table="ratings"] tbody')
  one.ratings.forEach((rating, index) => {
    const row = document.createElement('tr')
    const cell = (words, kind) => {
      const td = document.createElement('td')
      if (kind !== undefined) td.dataset.kind = kind
      td.textContent = words
      row.append(td)
    }
    cell(`#${index + 1}`)
    for (const field of ['usability_rating', 'design_quality_rating', 'aesthetics_rating', 'learnability', 'efficency'])
      cell(rating[field], 'score')
    body.append(row)
  })
  const parts = document.querySelector('[data-list="parts"]')
  for (const [what, many] of Object.entries(one.counts).slice(0, 6)) {
    const li = document.createElement('li')
    li.innerHTML = `<span>${what}</span><b>${many}</b>`
    parts.append(li)
  }
  await document.querySelector('[data-field="screen"]').decode().catch(() => undefined)
  document.body.dataset.ready = 'true'
}

void main()
