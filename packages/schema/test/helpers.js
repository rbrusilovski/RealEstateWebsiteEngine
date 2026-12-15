// Inline valid documents for schema unit tests (fictional; harbor fixtures live in test/fixtures).
export const img = (over = {}) => ({
  src: '../../media/a.png', alt: 'Front porch at dusk', rights: 'owned', credit: 'Fixture Studio', provenance: 'photographer', ...over,
});

export const site = (over = {}) => ({
  schema_version: 1,
  fixture: true,
  site_url: 'https://okafor-homes.test',
  segment: 'solo_agent',
  display_name: 'Maren Okafor',
  identity: {
    brokerage: { licensed_name: 'Tidewater Lane Realty LLC', phone: '(409) 555-0100' },
    license_states: ['TX'],
    primary_people: ['maren-okafor'],
  },
  is_realtor_member: true,
  mls: { names: ['Gulf Shore MLS (fictional)'] },
  listing_mode: 'manual',
  texts_leads: true,
  ccpa: { meets_thresholds: false, sells_or_shares_personal_info: false },
  nap: { name: 'Maren Okafor', address: { city: 'Port Alder', state: 'TX', postal_code: '77999' }, phone: '(409) 555-0142' },
  contact: { phone: '(409) 555-0142', email: 'maren@okafor-homes.test' },
  markets: [{ name: 'Port Alder', kind: 'city', state: 'TX' }],
  analytics: { provider: 'none' },
  ...over,
});

export const listing = (over = {}) => ({
  schema_version: 1,
  fixture: true,
  address: { street: '412 Heron Way', city: 'Port Alder', state: 'TX', postal_code: '77999' },
  status: 'active',
  status_date: '2026-11-20',
  client_role: 'listing',
  agent: 'maren-okafor',
  seller_authorization: true,
  photo_rights: 'owned',
  price: { amount: 389000 },
  facts: { property_type: 'single_family', beds: 3, baths: 2 },
  images: [img()],
  ...over,
});

export const person = (over = {}) => ({
  schema_version: 1,
  fixture: true,
  full_name: 'Maren Okafor',
  is_licensed: true,
  licenses: [{ state: 'TX', type: 'sales_agent', number: '0999142', fixture: true }],
  headshot: img(),
  ...over,
});
