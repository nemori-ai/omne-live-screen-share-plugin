// Whether this plugin's own server side has been reached yet, as a person reads it. A page is drawn before its
// protocol is there, so the first calls answer nothing; that wait is not silence, and giving up is not silence
// either. Once it answers, the tab says nothing of it: a thing that works says nothing.
export function reaching({ tried, gave, reached = false }) {
  if (reached) return { kind: 'reached', said: '' }
  if (gave) return { kind: 'gave-up', said: `接不上看屏幕这一侧（试了 ${String(tried)} 次）。重新打开这个页签再试。` }
  return { kind: 'reaching', said: '正在接上看屏幕' }
}
