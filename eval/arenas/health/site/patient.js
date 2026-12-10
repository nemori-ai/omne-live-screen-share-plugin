// Reads one patient's record from a FHIR server and lays it out as a person would read it.
const where = new URLSearchParams(location.search)
const server = where.get('fhir') ?? 'http://localhost:8090/fhir'
const patient = where.get('patient') ?? ''
const rows = Number(where.get('rows') ?? 12)

const text = (node, words) => {
  node.textContent = words
  return node
}
const cell = (row, words, kind) => {
  const td = document.createElement('td')
  if (kind !== undefined) td.dataset.kind = kind
  row.append(text(td, words))
}

/** One page of resources, as the server sorted them: a record of thousands is not read to its end to show twelve. */
async function got(what, query) {
  const body = await (await fetch(`${server}/${what}?${query}`)).json()
  return (body.entry ?? []).map(each => each.resource)
}

const instant = resource => resource.effectiveDateTime ?? resource.performedDateTime ?? ''
const day = resource => instant(resource).slice(0, 10)

function show(person) {
  document.querySelector('[data-field="name"]').textContent =
    `${(person.name?.[0]?.given ?? []).join(' ')} ${person.name?.[0]?.family ?? ''}`.trim()
  document.querySelector('[data-field="born"]').textContent = person.birthDate ?? '—'
  document.querySelector('[data-field="id"]').textContent = person.id ?? '—'
  document.title = `My health record — ${person.name?.[0]?.family ?? person.id}`
}

function results(observations) {
  const body = document.querySelector('[data-table="results"] tbody')
  const named = observations
    .filter(each => each.code?.text !== undefined && each.valueQuantity?.value !== undefined)
    // A total order, so the same record always lays out the same way: newest first by the whole instant, then by
    // name, then by the id of the record. Two values of one test at one instant are both in the record; without the
    // id the server's order of the moment would pick which one shows.
    .sort(
      (a, b) =>
        day(b).localeCompare(day(a)) ||
        a.code.text.localeCompare(b.code.text) ||
        instant(b).localeCompare(instant(a)) ||
        (a.id ?? '').localeCompare(b.id ?? ''),
    )
  const seen = new Set()
  for (const each of named) {
    if (seen.has(each.code.text) || seen.size >= rows) continue
    seen.add(each.code.text)
    const row = document.createElement('tr')
    cell(row, each.code.text)
    cell(row, String(each.valueQuantity.value), 'value')
    cell(row, each.valueQuantity.unit ?? '')
    cell(row, day(each))
    body.append(row)
  }
}

function listed(what, items, say) {
  const list = document.querySelector(`[data-list="${what}"]`)
  for (const item of items.slice(0, rows)) {
    const li = document.createElement('li')
    li.innerHTML = say(item)
    list.append(li)
  }
}

async function main() {
  const [person] = await got('Patient', `_id=${encodeURIComponent(patient)}`)
  if (person === undefined) {
    document.body.innerHTML = '<p style="padding:28px">No such record.</p>'
    return
  }
  show(person)
  // Sorted newest first by the server, so the same record always lays out the same way.
  // Newest first from the server, far more than are shown, so which twelve are shown does not depend on where a page was cut.
  const asked = `patient=${encodeURIComponent(patient)}&_count=200&_sort=-date`
  const [observations, medicines, procedures] = await Promise.all([
    got('Observation', asked),
    got('MedicationRequest', asked),
    got('Procedure', asked),
  ])
  results(observations)
  const name = each => each.medicationCodeableConcept?.text ?? each.medicationCodeableConcept?.coding?.[0]?.display ?? '—'
  const sorted = [...medicines].sort((a, b) => name(a).localeCompare(name(b)) || (a.id ?? '').localeCompare(b.id ?? ''))
  listed('medicines', sorted, each => {
    const dose = each.dosageInstruction?.[0]?.doseAndRate?.[0]?.doseQuantity
    const how = dose === undefined ? '' : ` <span class="dose">${dose.value} ${dose.unit ?? ''}</span>`
    return `${name(each)}${how}`
  })
  const byDay = (a, b) => day(b).localeCompare(day(a))
  listed(
    'procedures',
    [...procedures].sort((a, b) => byDay(a, b) || (a.code?.text ?? '').localeCompare(b.code?.text ?? '')),
    each => `${each.code?.text ?? '—'} <span class="dose">${day(each)}</span>`,
  )
  document.body.dataset.ready = 'true'
}

void main()
