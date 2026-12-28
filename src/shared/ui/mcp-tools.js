// Registers the MCP tools (read_fire_projection and update_fire_assumptions)

import { clampRetireAgeA, clampRetireAgeB, wholeAge } from '../core/inputs/clamps.js';
import { answerInput } from './inputs/answer-input.js';
import { fieldEditLabel, fieldName } from './inputs/field-edit.js';
import { exampleVisit } from './plans/example-snapshot.js';
import { missingAnswers, planReady } from './plans/plan-ready.js';
import { saveInputs } from './plans/autosave.js';
import { flushRender } from './results/render-scheduler.js';
import { syncContributionControls } from './inputs/sync-contribution-controls.js';
import { planStartAccepts, planStartEditLabel, planStartEditName, planStartKeys, planStartSchemaFor, setPlanStartKey } from './inputs/plan-start-inputs.js';
import { FIELDS } from '#country/ui/seam-FIELDS';
import { mcpAccepts } from '#country/core/seam-mcpAccepts';
import { numberInLimits } from '../core/inputs/field-limits.js';
import { mcpSchemaFor } from '#country/core/seam-mcpSchemaFor';
import { render } from '#country/ui/seam-render';
import { syncControls } from '#country/ui/seam-syncControls';

  // load-time: filters FIELDS, an imported constant; reads nothing a statement writes.
  // The update_fire_assumptions MCP tool exposes every numeric field plus each field marked
  // `mcp`, in registry order, then the plan start keys (not fields: set-only, plan-start-inputs.js). Values of the wrong type,
  // outside a choice's list or outside a number's `min`/`max` are ignored.
  const MCP_FIELDS = FIELDS.filter((field) => field.type === 'number' || field.mcp);
  // The undo label of one call: "Assistant changed: " and the keys whose value moved (a clamp that moved only another key names none).
  function mcpEditLabel(keys) {
    return (before, after) => {
      const moved = keys.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
      const nameOf = (k) => (planStartKeys().includes(k) ? planStartEditName(k) : fieldName(k));
      if (moved.length === 0) return 'Assistant changed settings';
      if (moved.length === 1) {
        const k = moved[0];
        const label = planStartKeys().includes(k) ? planStartEditLabel(k) : fieldEditLabel(MCP_FIELDS.find((f) => f.key === k));
        return 'Assistant changed: ' + label(before, after);
      }
      const shown = moved.slice(0, 3).map(nameOf).join(', ');
      return 'Assistant changed: ' + shown + (moved.length > 3 ? ` and ${moved.length - 3} more` : '');
    };
  }
  // What both tools answer: the results, or, while the plan is not complete, what it still needs.
  function toolReply() {
    if (exampleVisit) return { ...window.fireProjection, note: 'These are the results of an example household, not the person\'s plan.' };
    if (planReady()) {
      if (window.fireProjection === null) flushRender(); // the last answer was given a moment ago, and is not drawn yet
      return window.fireProjection;
    }
    return { status: 'needs answers', message: 'There are no results until the plan has these answers. An item marked onPageOnly is answered on the page.', missing: missingAnswers(MCP_FIELDS.map((field) => field.key)) };
  }
  export function registerMcpTools() {
    if (mc?.registerTool) {
      mc.registerTool({
        name: 'update_fire_assumptions',
        title: 'Update FIRE assumptions',
        description:
          'Update one or more FIRE projection assumptions and refresh the visible forecast.',
        inputSchema: {
          type: 'object',
          properties: Object.fromEntries([
            ...MCP_FIELDS.map((field) => [field.key, mcpSchemaFor(field)]),
            ...planStartKeys().map((key) => [key, planStartSchemaFor(key)]),
          ]),
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, untrustedContentHint: false },
        execute: async (input) => {
          if (exampleVisit) return { status: 'example', message: 'Nothing was changed: the page is showing an example household, not the person\'s plan. They can go back to their plan with the button at the top of the page.' };
          // What the call accepts, found first with no write: a call that accepts nothing skips the edit (an empty one that is not
          // a merge would close an open typed entry).
          const fields = MCP_FIELDS.filter((f) => input && Object.hasOwn(input, f.key) && mcpAccepts(f, input[f.key]) && (typeof input[f.key] !== 'number' || numberInLimits(f.key, input[f.key])));
          const starts = planStartKeys().filter((k) => input && Object.hasOwn(input, k) && planStartAccepts(k, input[k]));
          if (fields.length || starts.length) {
            // The write order: the accepted fields in registry order (the writes are independent), then the plan start keys (the month first).
            const order = fields.map((f) => f.key);
            const keys = [...order, ...starts];
            answerInput(mcpEditLabel(keys), order, (s) => {
              // A whole age field (`int`) is written as the nearest whole age, as typing writes it.
              for (const f of fields) s[f.key] = f.int ? wholeAge(input[f.key]) : input[f.key];
              // The plan start keys go through setPlanStartKey (it stores only a set value and prunes).
              for (const k of starts) setPlanStartKey(s, k, input[k]);
              // Each written field's clamp hook, as typing runs it, after all the writes (so a call that turns a limit's switch on and
              // sets a value past the old limit keeps the value, whatever the order of its keys); a rejected value runs none.
              for (const field of fields) (field.onInput || field.onChange)?.(s);
              clampRetireAgeA(s);
              clampRetireAgeB(s);
            });
          }
          syncControls();
          syncContributionControls();
          render();
          saveInputs();
          return toolReply();
        },
      });
      mc.registerTool({
        name: 'read_fire_projection',
        title: 'Read FIRE projection',
        description: 'Read the currently displayed headline projection results.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true, untrustedContentHint: false },
        execute: async () => toolReply(),
      });
    }
  }
  // load-time: reads document.modelContext; reads nothing a statement writes.
  const mc = document.modelContext;
