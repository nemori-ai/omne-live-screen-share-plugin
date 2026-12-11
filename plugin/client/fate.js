// What becomes of an entry, as a person reads it. The status and the word are the app's own, so the same fate
// reads the same here as anywhere else in it; the verb is this plugin's, since no shared word says what a call
// did with a sentence. The words are those of STATE_LABELS in the app's ui-kit, copied because a plugin is given
// the components, not that table; a test holds them, so a change there shows up here as a red test.
export const FATE = {
  taken: { status: 'done', label: '已处理', verb: '说了一句' },
  refused: { status: 'stopped', label: '已停止', verb: '说了一句，没交进去' },
  unknown: { status: 'failed', label: '结果不明', verb: '说了一句，不知道交进去没有' },
}
