import React, { useCallback } from 'react';
import { report, slots, useResource } from './data';

const meals = [
  ['Breakfast', 'Spinach and tomato omelette with wholegrain toast', 'Tofu scramble with spinach, peppers and a whole-wheat roti'],
  ['Lunch', 'Cucumber salad, grilled tofu and brown rice', 'Green beans, grilled chicken or tofu and a whole-wheat roti'],
  ['Dinner', 'Roasted cauliflower, fish or tofu and millet', 'Broccoli and mushroom stir-fry with tofu and brown rice']
];

export function MealIdeas({ reading, goals }) {
  const value = reading?.value;
  const index = reading ? slots.indexOf(reading.slot) : 0;
  const ceiling = index === 0 ? goals.fasting : goals.afterMeal;
  const alternate = ceiling && value > ceiling;
  const context = reading ? reading.slot + ' · ' + value + ' mg/dl' : 'No readings yet today';
  if (value < 70 || value >= 250) {
    return <section className="meal safety" role="alert">
      <p className="kicker">{context}</p><h2>Check your current glucose first</h2>
      <p>A logged reading may be out of date. If this is current, follow your diabetes action plan now.</p>
      {value < 70 ? <>
        <p>If confused, unable to swallow or unconscious, get emergency help immediately. Give nothing by mouth if swallowing is unsafe. Use prescribed glucagon as directed.</p>
        {value < 55 && <p>Below 55 mg/dl, get immediate help. You may be unable to treat this yourself.</p>}
        <p>Adults who can safely swallow can take 15 g of fast-acting carbs, then recheck after 15 minutes. Repeat if still below 70. Children may need a different amount.</p>
        <a href="https://www.cdc.gov/diabetes/treatment/treatment-low-blood-sugar-hypoglycemia.html">CDC treatment guide ↗</a>
      </> : <>
        <p>At 250 mg/dl or above, check ketones. Seek emergency care for elevated ketones, persistent readings of 300 or above, trouble breathing, fruity breath or vomiting that prevents drinking.</p>
        <a href="https://www.cdc.gov/diabetes/about/diabetic-ketoacidosis.html">CDC ketoacidosis guide ↗</a>
      </>}
    </section>;
  }
  return <section className="meal">
    <div className="meal-head"><div>
      <p className="kicker">{context}</p>
      <h2>{index === 3 ? 'Ideas for tomorrow' : 'Your next plate'}</h2>
      <p>{!reading ? 'Log a reading to highlight the next meal.' : !ceiling ?
        'Set a personal glucose ceiling below to tailor these examples.' : alternate ?
        'Above your chosen ceiling of ' + ceiling + ' mg/dl. Try a fibre-rich pairing with protein and water instead of a sweet drink.' :
        'Within your chosen ceiling of ' + ceiling + ' mg/dl. Keep meal timing and carb portions consistent with your plan.'}</p>
      <p>½ non-starchy vegetables · ¼ lean protein · ¼ carb foods</p>
    </div><div className="plate" aria-hidden="true" /></div>
    <div className="meals">{meals.map(([name, main, swap], i) =>
      <div className={i === index % 3 ? 'next' : ''} key={name}>
        <h3>{name} {i === index % 3 && <small>Next</small>}</h3>
        {alternate ? swap : main}
      </div>)}</div>
    <p>Based on today’s last recorded slot, not a live reading. Follow your care team’s portions and medication schedule. <a href="https://www.cdc.gov/diabetes/healthy-eating/diabetes-meal-planning.html">CDC plate guide ↗</a></p>
  </section>;
}

export default function MealPlan({ plan }) {
  const load = useCallback(signal => report('daily', plan.date, signal), [plan.date]);
  const { data, error } = useResource(plan.date, load);
  if (error) return <p role="alert">Can’t load today’s readings. {error}</p>;
  if (!data) return <p role="status">Checking today’s readings…</p>;
  return <MealIdeas reading={data.readings.at(-1)} goals={plan.goals} />;
}
