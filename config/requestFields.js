// Stable behavior choices. Admin can create any number of named request types.
export const requestKinds = ['SELL', 'BOOK_ARTIST', 'SECOND_HAND', 'COLLABORATION', 'OTHER'];
export const requestStatuses = ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'];
export const defaultRequestTypes = [
  {
    code: 'sell-artwork',
    name: 'Sell painting / craft',
    kind: 'SELL',
    description: 'Submit one artwork for individual sale approval.',
  },
  {
    code: 'book-artist',
    name: 'Book an artist',
    kind: 'BOOK_ARTIST',
    description: 'Request an artist or craft artist booking.',
  },
  {
    code: 'second-hand',
    name: 'Sell second-hand artwork',
    kind: 'SECOND_HAND',
    description: 'Submit a pre-owned painting or craft for review.',
  },
  {
    code: 'brand-collaboration',
    name: 'Brand collaboration',
    kind: 'COLLABORATION',
    description: 'Propose a brand or creative collaboration.',
  },
];
