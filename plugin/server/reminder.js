// The words that go with each entry so the agent behind the call can find the screens it was not shown.
// They are part of the entry's text: the system prompt and the tool declarations are not touched.
//
// Every entry carries the same one line. A handing takes only the latest entries with it, so words written
// once, in the first entry of a call, would seldom reach the agent; what does not fit a line is in the skill.

/** The prefix of this plugin's tools: a tool is named by it and its own name. */
export const PREFIX = 'sharedwindow__'

/** The name of the skill that says how to use the notes and the tools. */
export const SKILL = 'shared-window'

// The line says what a worker can do, by the prefix rather than by each name: the call reads this line and
// answers from it. A real call showed what leaving a thing out costs — asked to ring a button on the person's
// screen, it said it could not, because nothing here said a worker could. Names belong to the skill; what can
// be done at all belongs here.
//
// Two read this line, and the words above it name pictures the worker gets. The call is told first that those
// pictures are not its own, or it answers that the share did not reach it, and that nothing is looked at until it
// hands over, or it answers that the worker is already looking and hands nothing over.

/** The line: the timeline, what the call is to do, what the worker is to do, and where more is said. */
export const LINE = call =>
  `[screen] timeline ${call}. The pictures above went to the worker, not to you: on the call you see no screen, and the share is working. Anything about that screen — reading it, waiting on it, ringing a place on it for the person to see — a worker does, and only after you hand over a delegation saying what you want done. Until you do, nobody is looking and you have no answer. Do not say you cannot: hand over. Worker, Tools under ${PREFIX}. Skill: ${SKILL}.`

/** The screen numbers a note names, in the order it names them, each once. */
export const namedIn = text => [...new Set([...text.matchAll(/screen #(\d+)/gu)].map(([, number]) => Number(number)))]

/**
 * How many pixels each picture of this note is. A place is rung in the pixels of a picture, so whoever rings
 * has to know its size, and a model does not reliably know the size of a picture it was shown.
 *
 * The line once also spelled out the whole call of the tool, to spare the worker reading the skill first. Four
 * real calls read the skill all the same, so those words were taken out: they cost every entry and bought nothing.
 */
export const RING = sizes =>
  `[screen] Picture sizes in pixels, for ${PREFIX}here: ${sizes.map(({ screen, width, height }) => `screen #${String(screen)} is ${String(width)}×${String(height)}`).join(', ')}.`

/** An entry's words, then the line, then the sizes of the pictures it names when they are known. */
export const reminded = ({ text, call, sizes = [] }) =>
  sizes.length === 0 ? `${text}\n${LINE(call)}` : `${text}\n${LINE(call)}\n${RING(sizes)}`
