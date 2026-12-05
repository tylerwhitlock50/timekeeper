-- Single-row business settings: invoice branding, payment details, numbering.
CREATE TABLE IF NOT EXISTS settings (
  id                   smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name        text NOT NULL DEFAULT 'TW-Analytics',
  business_address     text,
  business_email       text,
  business_phone       text,
  tax_id               text,
  payment_instructions text,
  invoice_footer       text,
  invoice_prefix       text NOT NULL DEFAULT 'TW',
  default_terms_days   integer NOT NULL DEFAULT 30 CHECK (default_terms_days >= 0),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
