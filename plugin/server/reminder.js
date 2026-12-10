// The words that go with each entry so the agent behind the call can find the screens it was not shown.
// They are part of the entry's text: the system prompt and the tool declarations are not touched.
//
// Every entry carries the same one line. A handing takes only the latest entries with it, so words written
// once, in the first entry of a call, would seldom reach the agent; what does not fit a line is in the skill.

/** The prefix of this plugin's tools: a tool is named by it and its own name. */
export const PREFIX = 'sharedwindow__'

/** The name of the skill that says how to use the notes and the tools. */
export const SKILL = 'shared-window'

/** The line: the number of the timeline, the two tools, what they are not, and where more is said. */
export const LINE = call =>
  `[screen] timeline ${call}. Fetch only screens you were not shown, through Tools: ${PREFIX}history lists them, ${PREFIX}picture gives one. Screen is another tool: it pictures the server's own machine. Skill: ${SKILL}.`

export const reminded = ({ text, call }) => `${text}\n${LINE(call)}`
