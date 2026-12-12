// Tells the voice model at call start what this plugin gives the backend worker.
//
// Putting this on `live.before_open` instead of pushing it mid-call via `session.thinking.append` matters:
// when a voice model receives a `session.thinking.append` at the end of a spoken turn, it speaks from that
// context instead of delegating to the backend. Knowing at call start that the backend sees any shared window
// lets the voice model delegate natively as soon as the person asks about their screen.

export const BUILTIN = 'screen-share-open'

export const BRIEF =
  'Shared screen (plugin active on this call): the person may share one or more windows of their screen while ' +
  'talking. You cannot see those windows yourself and receive no images. The backend worker receives the ' +
  'screenshots of every shared window and can read text, numbers, and UI on it, check earlier screens, watch a ' +
  'window until it stops changing, or draw a ring with a label on a place in that window for the person to see. ' +
  'Delegate to the backend whenever the person asks about what is on their screen or a shared window, or asks ' +
  'you to point at, circle, highlight, or watch something on it. Do not say you cannot see or mark it: delegate ' +
  'to the backend first, then tell the person briefly that you are checking on it.'

export function opener() {
  return {
    name: BUILTIN,
    async invoke(input) {
      const subject = input?.subject
      if (typeof subject?.instructions !== 'string') return { kind: 'output', value: { kind: 'observed' } }
      return {
        kind: 'output',
        value: {
          kind: 'rewrite',
          subject: { ...subject, instructions: `${subject.instructions}\n\n${BRIEF}` },
        },
      }
    },
  }
}
