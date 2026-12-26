// The children list: adds its rows to the sidebar

import { DYN } from '../../core/inputs/dyn.js';
import { CHILD_BIRTH_YEAR_MAX, CHILD_BIRTH_YEAR_MIN } from '../../../shared/core/inputs/lists.js';

  export function addChildrenList() {
    DYN.children = {
      key: 'children',
      container: 'childFields',
      prefix: 'child',
      noun: 'child',
      rowTitle: (i) => `Child ${i + 1}`,
      addLabel: '+ Add a child',
      note: 'Children in your household, including planned ones.',
      tip: "Feeds the Canada Child Benefit, the Canada Groceries and Essentials Benefit and the provincial child benefits and family credits (Ontario, BC, Alberta, Quebec, Saskatchewan, Manitoba, Nova Scotia, New Brunswick, Newfoundland and Labrador and PEI). Spending is NOT adjusted automatically: add what children cost under household spending, additional expenses or spending changes.",
      fresh: () => ({ birthYear: new Date().getFullYear(), student: false }),
      fields: [
        {
          key: 'birthYear',
          kind: 'num',
          label: 'Birth year',
          short: 'A future year counts from birth',
          tip: 'The calendar year the child was (or will be) born.',
          min: CHILD_BIRTH_YEAR_MIN,
          max: CHILD_BIRTH_YEAR_MAX,
          step: 1,
        },
        {
          key: 'joinYear',
          kind: 'num',
          int: true,
          blank: true,
          placeholder: 'From birth',
          label: 'Joins the household in',
          short: 'Blank: from the birth year',
          tip: 'For a child who joins the household after birth, such as an adopted child: the year the child moves in. The child counts for that whole year and every year after, for the Canada Child Benefit, the Canada Groceries and Essentials Benefit, the provincial benefits and the dependant amounts. The benefits really start the month after the child moves in, so the join year\'s benefits are overstated. Age still comes from the birth year. Leave blank for a child who has lived with you since birth. Adoption expense credits are not modeled.',
          min: CHILD_BIRTH_YEAR_MIN,
          max: CHILD_BIRTH_YEAR_MAX,
          step: 1,
        },
        {
          key: 'student',
          kind: 'check',
          label: 'Full-time student after 18',
          short: 'For credits that extend past 18',
          tip: 'Recorded for the credits that arrive in a later update. It has no effect on the projection today.',
        },
        {
          key: 'respBalance',
          kind: 'money',
          label: 'RESP balance today',
          short: 'Education savings; not in your own savings',
          tip: "What the child's registered education savings plan holds. It grows at your stock return, tax-free, and is not counted in your savings or net worth: it pays for the studies.",
          step: 1000,
        },
        {
          key: 'respYearly',
          kind: 'money',
          label: 'RESP contribution a year',
          short: 'Until the studies start, 17 at the latest',
          tip: 'The same dollars every year, not raised with inflation. The federal grant adds 20%, up to $500 a year ($1,000 when an earlier year was missed) and $7,200 for the child. Contributions stop at $50,000. For the full grant, $2,500 a year is enough.',
          step: 100,
        },
        {
          key: 'respGrants',
          kind: 'money',
          label: 'Grants received so far',
          short: 'On the RESP statement; 0 if none',
          tip: 'The Canada Education Savings Grant the plan has received. It sets how much grant is left, this year\'s catch-up included, and the planner takes five times this as what you have contributed.',
          step: 100,
        },
        {
          key: 'respStudyAge',
          kind: 'num',
          int: true,
          blank: true,
          placeholder: '18',
          label: 'Studies start at age',
          short: 'The RESP is then paid out over 4 years',
          tip: 'The RESP is paid out evenly over the four years from this age, and lowers what your savings must pay. Add the cost of the studies itself under extra expenses. The payments are the student\'s income, so the planner counts no tax. A child who does not study is not modeled: the grants would go back and the growth would be taxed.',
          min: 16,
          max: 30,
          step: 1,
        },
      ],
    };
  }
