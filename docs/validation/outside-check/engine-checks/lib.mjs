import { ensureUsConditions, loadEngine } from '../../../../tests/helpers/engine-node.mjs';
ensureUsConditions();
export const E=await loadEngine({ taxYear: +(process.env.TAX_YEAR || 2026) });
export const store=await E.src('shared/core/store.js');
export const plan=await E.src('us/core/cliff-plan/planning.js');
export const cps=(await E.src('us/core/cliff-plan-store.js')).cliffPlanStore;
export const {normalizeState}=await E.src('us/ui/inputs/normalize-state.js');
export const {projectionVerdict}=await E.src('shared/core/analysis/projection-verdict.js');
export const {variantContext,storeContext}=await E.src('us/core/projection/store-context.js');
export const sim=await E.src('shared/core/projection/simulate.js');
export const {simulateWith}=await E.src('shared/core/projection/runs.js');
export const room=await E.src('shared/core/analysis/spending-room.js');
export const {nestEggs}=await E.src('shared/core/analysis/nest-egg.js');
export const hh=await import('../../../../tests/helpers/random-households.mjs');
export function set(p){store.assignState(normalizeState({...p}));plan.refreshCliffPlan();return store.state;}
export const ctxFor=()=>{const b=store.state;return (v,o)=>variantContext(b,v,{overrides:o});};
export const freshSim=(p)=>{set(p);return simulateWith(storeContext());};
