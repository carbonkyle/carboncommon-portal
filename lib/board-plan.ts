// 2027 new-business plan (base case) for the office growth board, copied from the
// "The Ecosystem residential projection 2027" sheet (Monthly tab, Base block) on 17 Dec 2026.
// If the projection changes, update these numbers. Revenue is "Money in (ex GST)".
export const GOAL_YEAR = 2027;
export const REVENUE_GOAL = 1_000_000; // all revenue ex GST for the year

const AGENCIES = [0, 1.386, 2.838, 3.564, 2.112, 0, 0, 0, 0, 0, 0, 0];
const LISTINGS = [0, 0, 14.553, 44.352, 81.774, 103.95, 103.95, 103.95, 103.95, 103.95, 103.95, 103.95];
const REVENUE = [0, 0, 25936, 79043, 145736, 185258, 185258, 185258, 185258, 185258, 185258, 185258];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const PLAN_MONTHLY = MONTHS.map((label, i) => ({ month: i + 1, label, agencies: AGENCIES[i], listings: LISTINGS[i], rev: REVENUE[i] }));
