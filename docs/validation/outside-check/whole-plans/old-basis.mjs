// The cost-basis rule of the engine before V334 (US) and V186 (Canada), as patches for a temporary copy of src/ (loadEngine): the basis is held to
// the market value after a fall and never comes back. For basis-loss.mjs and the switch `oldBasis` of ours.mjs.
export const OLD_BASIS = [['shared/core/withdrawals/taxable-basis.js', 'return basis - balance > balance * 1e-9;', 'return false;']];
