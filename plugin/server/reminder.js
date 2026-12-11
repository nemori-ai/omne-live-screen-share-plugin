// The words that go with each entry so the agent behind the call can find the screens it was not shown.
// They are part of the entry's text: the system prompt and the tool declarations are not touched.
//
// Every entry carries the same one line. A handing takes only the latest entries with it, so words written
// once, in the first entry of a call, would seldom reach the agent; what does not fit a line is in the skill.

/** The prefix of this plugin's tools: a tool is named by it and its own name. */
export const PREFIX = 'sharedwindow__'

/** The name of the skill that says how to use the notes and the tools. */
export const SKILL = 'shared-window'

// The line names the two tools a worker needs to answer from a note it was not shown the screens of. The rest
// of what this plugin lends — waiting on a window, pointing at a place in it, asking for one — is in the skill,
// which is read once; naming every tool here would ride on every entry for the sake of being read once.
//
// Two read this line, and the words above it name pictures the worker gets. The call is told first that those
// pictures are not its own, or it answers that the share did not reach it, and that nothing is looked at until it
// hands over, or it answers that the worker is already looking and hands nothing over.

/** The line: the timeline, what the call is to do, what the worker is to do, and where more is said. */
export const LINE = call =>
  `[screen] timeline ${call}. The pictures above went to the worker, not to you: on the call you see no screen, and the share is working. A worker can look at one, but only after you hand over a delegation: until you do, nobody is looking and you have no answer. Worker, fetch only screens you were not shown, through Tools: ${PREFIX}history lists them, ${PREFIX}picture gives one. Screen is another tool: it pictures the server's own machine. Skill: ${SKILL}.`

export const reminded = ({ text, call }) => `${text}\n${LINE(call)}`
