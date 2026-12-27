// Works out the cash-flow diagram's five columns for one year (display dollars, colors), and the cash-flow chart tooltip's spending-band items

import { displayValue } from '../../../shared/core/format/charts.js';
import { sankeyModel } from '../../../shared/core/format/sankey-model.js';
import { isDarkTheme } from '../../../shared/ui/charts/chart-colors.js';
import { sankeyColumns } from '../../core/income/sankey-columns.js';
import { storeContext } from '../../core/projection/store-context.js';

  // The row's groups and items (sankeyColumns, raw nominal dollars, list items recomputed from the inputs) in display dollars:
  // the layoutSankey model `{ total, columns, links }`, or null when the year has under one display dollar.
  export function computeSankeyFlow(row) {
    const cols = sankeyColumns(storeContext({ withPlan: false }), row);
    return sankeyModel(cols, (n) => displayValue(n, row.year, row.cumFactor), isDarkTheme());
  }

  // The tooltip's items under the cash-flow chart's spending bands, for one row (raw nominal dollars, the Sankey's own split):
  // the Healthcare band's parts, each loan, each extra / one-time expense, and the active spending tier's name (or null).
  export function spendingBandItems(row) {
    const cols = sankeyColumns(storeContext({ withPlan: false }), row),
      everyday = cols.out.find((g) => g.key === 'everyday');
    return {
      healthcare: [
        { key: 'healthcare', label: 'Healthcare', value: row.healthcare },
        ...(row.medicalCare === undefined ? [] : [{ key: 'medicalCare', label: 'Medical care', value: row.medicalCare }]),
        { key: 'ltc', label: 'Long-term care', value: row.ltc },
      ],
      loans: cols.spendItems.loans,
      other: cols.spendItems.other,
      tier: everyday?.items[0]?.sub ?? null,
    };
  }
