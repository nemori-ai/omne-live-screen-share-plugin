// Puts the bytes of a picture into the host's media store and answers the reference it was committed to.
// The store is told the SHA-256 of what it was sent, and refuses a commit whose bytes are not those.

async function digestOf(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return `sha256:${[...digest].map(byte => byte.toString(16).padStart(2, '0')).join('')}`
}

const said = (step, answer) => new Error(`${step}: ${answer?.outcome ?? 'no answer'}`)

/** Uploads once. An answer that is not success is a failure with the step and the outcome in its message. */
export async function uploaded(media, tenant, bytes, mediaType) {
  const upload = crypto.randomUUID()
  const begun = await media['begin-upload']({ tenant, upload, mediaType, bytes: bytes.length })
  if (begun?.outcome !== 'succeeded') throw said('begin-upload', begun)
  let status = begun.body.status
  while (status.kind === 'uploading' && status.nextSequence * status.partBytes < bytes.length) {
    const offset = status.nextSequence * status.partBytes
    const sent = await media['append-upload-part']({
      tenant,
      upload,
      sequence: status.nextSequence,
      part: bytes.subarray(offset, offset + status.partBytes),
    })
    if (sent?.outcome !== 'succeeded') throw said('append-upload-part', sent)
    status = { ...status, nextSequence: sent.body.nextSequence }
  }
  const committed = await media['commit-upload']({ tenant, upload, digest: await digestOf(bytes) })
  if (committed?.outcome !== 'succeeded') throw said('commit-upload', committed)
  return committed.body.ref
}
