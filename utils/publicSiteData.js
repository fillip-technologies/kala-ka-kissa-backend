// Public JSON presentation only; no database queries.
export function publicRow(section, row) {
  const data = {
    ...row
  };
  delete data.active;
  delete data.sortOrder;
  delete data.createdAt;
  data.id = String(row.id);
  if (section === 'events') {
    data.endDate = row.endDate || null;
    data.availableSeats = Math.max(0, (row.stock || 0) - (row.reserved_stock || 0));
    if (row.bookingEnabled) {
      data.ticketPrice = String(row.ticketPrice);
      data.price = Number(row.ticketPrice) === 0 ? 'Free entry' : '₹' + Number(row.ticketPrice).toLocaleString('en-IN');
    }
    delete data.stock;
    delete data.reserved_stock;
  }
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
