// The matching engine. Hashing is symmetric: each device hashes its own topics
// with the event salt and checks membership in the other device's hash list, so
// both people see the same intersection with no server and no protocol.
//
// LCD ordering: add both positions together (sum = myRank + theirRank) and
// sort least to greatest. Rank 1 is the HIGHEST priority, so the smallest sum
// is the strongest match — a topic both people ranked 1st (sum 2) is the best
// possible result. Ties break by spread ascending, then label.

import { normalizeTopic, topicLabel } from '../normalize.js';
import { LCD_SHOW_COUNT, MODES } from '../constants.js';

export function createMatchService({ hasher }) {
  // Additive building: merge topics from several profiles (normal mode).
  // Order = concatenation in selection order; duplicates collapse later by
  // normalized label (first occurrence wins, preserving rank).
  function mergeTopics(profiles) {
    const merged = [];
    for (const profile of profiles || []) {
      for (const topic of profile?.topics || []) merged.push(topic);
    }
    return merged;
  }

  async function compare({ myTopics, theirHashes, salt, mode = MODES.MATCH }) {
    const theirList = (theirHashes || []).filter((h) => typeof h === 'string');
    const theirSet = new Set(theirList);

    // Dedupe my topics by normalized label, preserving list order (= rank).
    const seen = new Set();
    const ordered = [];
    for (const topic of myTopics || []) {
      const label = topicLabel(topic);
      const normalized = normalizeTopic(label);
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      ordered.push(topic);
    }

    const shared = [];
    for (let i = 0; i < ordered.length; i++) {
      const hash = await hasher.hashTopic(ordered[i], salt);
      if (!theirSet.has(hash)) continue;
      const myRank = i + 1;
      const theirRank = theirList.indexOf(hash) + 1;
      shared.push({
        label: topicLabel(ordered[i]),
        icon: ordered[i]?.icon ?? '',
        kind: ordered[i]?.kind ?? 'custom',
        sensitive: ordered[i]?.sensitive ?? false,
        hash,
        myRank,
        theirRank,
        sum: myRank + theirRank,
        floor: Math.min(myRank, theirRank),
        spread: Math.max(myRank, theirRank),
      });
    }

    const totalShared = shared.length;
    let result = shared;
    if (mode === MODES.LCD) {
      // LCD ordering: add both positions together and sort least to greatest.
      // Rank 1 is the HIGHEST priority, so the smallest sum is the strongest
      // match (1+1 = both ranked it first = best possible). Ties break by
      // spread ascending (closer agreement first), then label.
      result = [...shared].sort(
        (a, b) =>
          a.sum - b.sum ||
          a.spread - b.spread ||
          normalizeTopic(a.label).localeCompare(normalizeTopic(b.label)),
      );
      result = result.slice(0, LCD_SHOW_COUNT);
    } else {
      // Normal mode: zero common interests is a feature, not an error.
      result = [...shared].sort((a, b) => a.myRank - b.myRank);
    }

    // Icons never affect matching — only normalized labels are hashed. The
    // result carries both sides' totals so the UI can frame the outcome.
    return {
      shared: result,
      totalShared,
      myTotal: ordered.length,
      theirTotal: theirList.length,
    };
  }

  return { compare, mergeTopics };
}