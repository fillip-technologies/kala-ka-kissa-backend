// Public JSON presentation only; no database queries.
export function publicRow(section, row) {
  const data = {
    ...row
  };
  delete data.active;
  delete data.sortOrder;
  delete data.createdAt;
  data.id = String(row.id);
  if (section === 'events') data.endDate = row.endDate || null;
  if (section === 'podcasts') {
    data.guest = {
      name: row.guestName,
      discipline: row.guestDiscipline
    };
    delete data.guestName;
    delete data.guestDiscipline;
  }
  return data;
}
