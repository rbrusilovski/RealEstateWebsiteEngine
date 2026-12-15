---
# Defect: images[0].altered true without original_url (roadmap: altered image without original).
schema_version: 1
fixture: true
address:
  street: 412 Heron Way
  city: Port Alder
  state: TX
  postal_code: "77999"
agent: maren-okafor
seller_authorization: true
photo_rights: owned
facts:
  property_type: single_family
  beds: 3
  baths: 2
status: active
status_date: 2026-11-20
client_role: listing
price:
  amount: 389000
images:
  - src: ../../media/listings/412-heron-way-1.png
    alt: Front porch of 412 Heron Way, virtually staged with two chairs
    rights: owned
    credit: Fixture Studio
    provenance: photographer
    altered: true
    alteration_note: Virtually staged
---
