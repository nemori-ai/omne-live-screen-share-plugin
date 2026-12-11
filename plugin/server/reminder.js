// The words that go with each entry so the agent behind the call can find the screens it was not shown.
// They are part of the entry's text: the system prompt and the tool declarations are not touched.
//
// Every entry carries the same one line. A handing takes only the latest entries with it, so words written
// once, in the first entry of a call, would seldom reach the agent; what does not fit a line is in the skill.

/** The prefix of this plugin's tools: a tool is named by it and its own name. */
export const PREFIX = 'sharedwindow__'

/** The name of the skill that says how to use the notes and the tools. */
export const SKILL = 'shared-window'

// The line names the tools a note may call for while it is being read: two for the screens it was not shown,
// and one for "tell me when this finishes", which is a thing the person says in the call and so arrives as a
// note. Pointing at a place and asking for a window are things it does after deciding to, by which time it can
// read the skill; naming them here would ride on every entry for the sake of being read once.
//
// Two read this line, and the words above it name pictures the worker gets. The call is told first that those
// pictures are not its own, or it answers that the share did not reach it, and that nothing is looked at until it
// hands over, or it answers that the worker is already looking and hands nothing over.

/** The line: the timeline, what the call is to do, what the worker is to do, and where more is said. */
export const LINE = call =>
  `[screen] timeline ${call}. The pictures above went to the worker, not to you: on the call you see no screen, and the share is working. A worker can look at one, but only after you hand over a delegation: until you do, nobody is looking and you have no answer. Worker, through Tools, for screens you were not shown: ${PREFIX}history, ${PREFIX}picture; ${PREFIX}wait says when the window goes still. Screen pictures the server's machine. Skill: ${SKILL}.`

export const reminded = ({ text, call }) => `${text}\n${LINE(call)}`
