// All dashboard filters use India calendar dates and half-open UTC ranges.
export function reportRange(query, now = new Date()) {
  const indiaToday = new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
  let from = indiaToday;
  let to = indiaToday;
  const period = query.period || 'today';
  if (period === 'custom') {
    from = query.from;
    to = query.to;
  } else if (['week', '15days', 'month'].includes(period)) {
    const days = period === 'week' ? 7 : period === '15days' ? 15 : 30;
    from = new Date(Date.parse(indiaToday + 'T00:00:00Z') - (days - 1) * 86400000)
      .toISOString()
      .slice(0, 10);
    if (period === 'month') from = indiaToday.slice(0, 8) + '01';
  } else if (period !== 'today')
    throw Object.assign(new Error('Choose today, week, 15days, month or custom'), {
      status: 422,
    });
  for (const date of [from, to])
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date || '') ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      throw Object.assign(new Error('Invalid report dates'), { status: 422 });
  const start = new Date(from + 'T00:00:00+05:30');
  const end = new Date(Date.parse(to + 'T00:00:00+05:30') + 86400000);
  if (end <= start || end - start > 366 * 86400000)
    throw Object.assign(new Error('Report range must be within 366 days'), { status: 422 });
  return { from, to, start, end, period };
}
