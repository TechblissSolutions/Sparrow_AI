// Festivals and occasions Sparrow reminds brands about. Plain data, used by the screens.
// Dates that move each year are listed year by year (India). Add the next year's before it starts.
const EVERY_YEAR: [string, string][] = [
  ['01-01', 'New Year'], ['01-26', 'Republic Day'], ['03-08', "International Women's Day"], ['04-22', 'Earth Day'], ['05-01', 'Labour Day'],
  ['06-05', 'World Environment Day'], ['06-21', 'International Yoga Day'], ['07-01', "Doctors' Day"], ['08-15', 'Independence Day'],
  ['09-05', "Teachers' Day"], ['09-15', "Engineers' Day"], ['10-02', 'Gandhi Jayanti'], ['11-14', "Children's Day"], ['12-25', 'Christmas'],
];
const MOVING: [string, string][] = [
  ['2027-01-14', 'Lohri'], ['2027-01-15', 'Makar Sankranti'], ['2027-02-11', 'Vasant Panchami'], ['2027-03-06', 'Maha Shivaratri'],
  ['2027-03-10', 'Eid al-Fitr'], ['2027-03-22', 'Holi'], ['2027-03-26', 'Good Friday'], ['2027-04-07', 'Gudi Padwa and Ugadi'],
  ['2027-04-14', 'Baisakhi'], ['2027-04-15', 'Ram Navami'], ['2027-05-09', "Mother's Day"], ['2027-05-17', 'Eid al-Adha'],
  ['2027-06-20', "Father's Day"], ['2027-08-17', 'Raksha Bandhan'], ['2027-08-25', 'Janmashtami'], ['2027-09-04', 'Ganesh Chaturthi'],
  ['2027-09-30', 'Navratri'], ['2027-10-09', 'Dussehra'], ['2027-10-29', 'Diwali'], ['2027-11-14', 'Guru Nanak Jayanti'],
];

export type Occasion = { date: string; name: string; days: number; brief: string };

/** Occasions from today (YYYY-MM-DD) up to `within` days ahead, nearest first. */
export function upcoming(today: string, within = 30): Occasion[] {
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`);
  const year = Number(today.slice(0, 4));
  return [...[year, year + 1].flatMap((y) => EVERY_YEAR.map(([md, name]): [string, string] => [`${y}-${md}`, name])), ...MOVING]
    .map(([date, name]) => ({ date, name, days: Math.round((day(date) - day(today)) / 864e5), brief: name === 'New Year' ? `Happy New Year ${date.slice(0, 4)} greeting` : `${name} ${date.slice(0, 4)} greeting` }))
    .filter((o) => o.days >= 0 && o.days <= within)
    .sort((a, b) => a.days - b.days);
}
