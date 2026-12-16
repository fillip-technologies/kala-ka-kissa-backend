import { priceBreakdown, rupees } from './commercePricing.js';
import { vendorPricing } from '../models/commerceSettingsModel.js';

// Public JSON presentation only; no database queries.
export function publicRow(section, row, commerceSettings = null) {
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
      let ticketPrice = String(row.ticketPrice);
      if (row.type === 'workshop' && Number(row.ticketPrice) > 0 && commerceSettings?.pricing) {
        const breakdown = priceBreakdown(
          String(row.ticketPrice),
          vendorPricing(commerceSettings.pricing, 1, 'paidWorkshop'),
        );
        ticketPrice = rupees(breakdown.selling);
      }
      data.ticketPrice = ticketPrice;
      data.price = Number(ticketPrice) === 0 ? 'Free entry' : '₹' + Number(ticketPrice).toLocaleString('en-IN');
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
