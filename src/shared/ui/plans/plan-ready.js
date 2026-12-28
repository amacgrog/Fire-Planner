// Whether the plan on screen has every answer its results need, and the words shown while it has not

import { isReady, itemName, neededItems } from '../../core/inputs/setup-record.js';
import { state } from '../../core/store.js';

  // Always true for a plan without a setup record (every plan from before it). While it is false no result is worked out, drawn, printed,
  // exported or told to an assistant: every place that would asks this.
  export const planReady = () => isReady(state);

  export function answersToGo() {
    const n = neededItems(state).length;
    return `${n} ${n === 1 ? 'answer' : 'answers'} to go`;
  }
  // Why a control does nothing: `what` finishes "before".
  export function notReadyText(what) {
    const n = neededItems(state).length;
    return `Your plan needs ${n} more ${n === 1 ? 'answer' : 'answers'} before ${what}.`;
  }
  // For a tool: what is missing, in the setup's order. `onPageOnly`: a key none of the tool's own inputs can write (`writes`: its keys).
  export function missingAnswers(writes) {
    return neededItems(state).map((item) => ({
      id: item.id,
      label: itemName(state, item),
      keys: item.keys,
      ...(item.by === null ? {} : { orKey: item.by.key }),
      onPageOnly: item.keys.some((key) => !writes.includes(key)),
    }));
  }
