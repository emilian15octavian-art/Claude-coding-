// Lines a model wraps around its answer ("Here are five rules:", "I'm unable to...") are not insights.
// Used where insights are made (Notion reader, Knowledge uploads) and where they are read, so filler
// already stored in KV stops reaching the writer bots too.
const FILLER = /^(?:\*+\s*)?(?:here (?:are|is)\b|sure\b|certainly\b|of course\b|okay\b|ok\b|i(?:'m| am) (?:unable|not able|sorry)|i (?:can(?:no|')t|could not|couldn't|do not|don't|hope)|as an ai\b|unfortunately\b|based on (?:the|these|your)\b|(?:the )?following\b|these (?:are|rules|insights)\b|let me know\b|note:|in summary\b|overall\b)/i;
export const isInsight = (line) => {
  const s = String(line ?? '').replace(/^[-*\d.)\s]+/, '').trim();
  return s.length > 15 && s.length < 220 && !/https?:|spotify/i.test(s) && !FILLER.test(s) && !/:\**$/.test(s);
};
export const cleanInsights = (text, max = 5) => String(text ?? '').split('\n').map((l) => l.replace(/^[-*\d.)\s]+/, '').trim()).filter(isInsight).slice(0, max);
