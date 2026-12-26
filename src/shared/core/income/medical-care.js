// Medical care: the yearly cost in force at an age, from the base figure and its changes

  // The household's yearly medical care costs at Partner A's age `ageA`, in today's dollars: the change that started latest among
  // those active (the spending tiers' rule; on a tie the first row), else `medicalCare`. 0 where the inputs have neither (Canada).
  export function medicalCareAt(inputs, ageA) {
    const rows = inputs.medicalChanges;
    let best = null;
    if (rows !== undefined)
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (r.startAge <= ageA && ageA <= r.endAge && (best === null || r.startAge > best.startAge)) best = r;
      }
    return best !== null ? best.amount : inputs.medicalCare === undefined ? 0 : inputs.medicalCare;
  }
