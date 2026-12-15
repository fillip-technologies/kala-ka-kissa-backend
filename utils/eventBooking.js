import { integer } from './siteValidation.js';
import { paise, rupees } from './commercePricing.js';
import { reportRange } from './commerceDates.js';

export function eventAvailable(event) {
  return Boolean(event?.active && event.bookingEnabled &&
    (event.endDate || event.startDate) >= reportRange({ period: 'today' }).from);
}

// The ticket price is the final per-seat amount, including any event taxes.
// Artwork commission and shipping do not apply to event admission.
export function eventBookingFields(body) {
  const bookingEnabled = body.bookingEnabled === true || body.bookingEnabled === 'true';
  const ticketPrice = rupees(paise(body.ticketPrice ?? '0'));
  if (Number(ticketPrice) > 999999.99)
    throw Object.assign(new Error('Ticket price exceeds the supported limit'), { status: 422 });
  return {
    bookingEnabled,
    ticketPrice,
    stock: integer(body.stock ?? 0, 'unsold seats', 0, 1000000),
  };
}
