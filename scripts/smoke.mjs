// End-to-end API smoke test. Run with the server up: `npm run smoke`
// Creates its own client, exercises the whole flow, and cleans up after itself.

const BASE = process.env.BASE_URL ?? 'http://localhost:3000';

let failures = 0;

function assert(cond, label) {
  if (cond) {
    console.log(`  ok  ${label}`);
  } else {
    failures++;
    console.error(`FAIL  ${label}`);
  }
}

async function req(method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  if (res.status !== 204) {
    const ct = res.headers.get('content-type') ?? '';
    json = ct.includes('json') ? await res.json() : await res.arrayBuffer();
  }
  return { status: res.status, body: json, headers: res.headers };
}

console.log(`smoke test against ${BASE}\n`);

// health
{
  const r = await req('GET', '/api/health');
  assert(r.status === 200 && r.body.ok === true, 'health check');
}

// client
const client = await req('POST', '/api/clients', {
  name: `Smoke Test Co ${Math.floor(Math.random() * 1e6)}`,
  contact_name: 'Jane Doe',
  email: 'jane@example.com',
  address: '123 Main St\nSomewhere, UT 84000',
  default_rate: 95,
});
assert(client.status === 201 && client.body.default_rate === 95, 'create client');
const clientId = client.body.id;

// project
const project = await req('POST', '/api/projects', {
  client_id: clientId,
  name: 'Smoke Project',
});
assert(project.status === 201, 'create project');

// timer
const start = await req('POST', '/api/timer/start', {
  client_id: clientId,
  project_id: project.body.id,
  description: 'smoke timer',
});
assert(start.status === 201 && start.body.ended_at === null, 'timer start');

const doubleStart = await req('POST', '/api/timer/start', { client_id: clientId });
assert(
  doubleStart.status === 409 && doubleStart.body.running?.id === start.body.id,
  'double start is 409 with running entry'
);

const switched = await req('POST', '/api/timer/start', {
  client_id: clientId,
  description: 'switched task',
  stop_current: true,
});
assert(switched.status === 201 && switched.body.id !== start.body.id, 'stop_current switches timer');

const stopped = await req('POST', '/api/timer/stop', { description: 'switched + stopped' });
assert(
  stopped.status === 200 && stopped.body.ended_at !== null && stopped.body.description === 'switched + stopped',
  'timer stop closes entry and updates description'
);

const noTimer = await req('POST', '/api/timer/stop', {});
assert(noTimer.status === 404, 'stop with no running timer is 404');

// manual entry with rate override
const manual = await req('POST', '/api/entries', {
  client_id: clientId,
  description: 'manual work',
  started_at: '2026-06-09T15:00:00.000Z',
  ended_at: '2026-06-09T17:30:00.000Z',
  rate: 120,
});
assert(
  manual.status === 201 && manual.body.hours === 2.5 && manual.body.amount === 300,
  'manual entry: 2.5h @ $120 = $300'
);

const badEntry = await req('POST', '/api/entries', {
  client_id: clientId,
  started_at: '2026-06-09T17:00:00.000Z',
  ended_at: '2026-06-09T15:00:00.000Z',
});
assert(badEntry.status === 400, 'end-before-start rejected');

const defaultRate = await req('POST', '/api/entries', {
  client_id: clientId,
  description: 'default rate work',
  started_at: '2026-06-08T15:00:00.000Z',
  ended_at: '2026-06-08T16:00:00.000Z',
});
assert(defaultRate.body.rate === 95, 'rate defaults from client');

// unbilled list
const unbilled = await req('GET', `/api/entries?client_id=${clientId}&billed=false`);
const billableIds = unbilled.body.filter((e) => e.ended_at).map((e) => e.id);
assert(billableIds.length === 4, `4 unbilled entries (got ${billableIds.length})`);

// invoice
const invoice = await req('POST', '/api/invoices', {
  client_id: clientId,
  entry_ids: [manual.body.id, defaultRate.body.id],
  notes: 'Thanks for your business!',
});
assert(invoice.status === 201, 'create invoice');
assert(invoice.body.total === 395, `invoice total $395 (got ${invoice.body.total})`);
assert(/^TW-\d{4}-\d{4}$/.test(invoice.body.invoice_number), `invoice number format (${invoice.body.invoice_number})`);
assert(invoice.body.entries.length === 2, 'invoice has 2 line items');

const rebill = await req('POST', '/api/invoices', {
  client_id: clientId,
  entry_ids: [manual.body.id],
});
assert(rebill.status === 409, 'double-billing an entry is 409');

const editBilled = await req('PATCH', `/api/entries/${manual.body.id}`, {
  description: 'tamper',
});
assert(editBilled.status === 409, 'editing a billed entry is 409');

// PDF
const pdf = await req('GET', `/api/invoices/${invoice.body.id}/pdf`);
const magic = new TextDecoder().decode(new Uint8Array(pdf.body).slice(0, 4));
assert(
  pdf.status === 200 && pdf.headers.get('content-type') === 'application/pdf' && magic === '%PDF',
  'invoice PDF streams with %PDF magic bytes'
);

// void
const voided = await req('DELETE', `/api/invoices/${invoice.body.id}`);
assert(voided.status === 204, 'void invoice');
const afterVoid = await req('GET', `/api/entries?client_id=${clientId}&billed=false`);
assert(
  afterVoid.body.filter((e) => e.ended_at).length === 4,
  'voiding returns entries to unbilled'
);

// charges: one-off + recurring, mixed into an invoice with time
const oneOff = await req('POST', '/api/charges', {
  client_id: clientId,
  description: 'Domain renewal',
  category: 'reimbursement',
  charge_date: '2026-06-10',
  quantity: 2,
  unit_amount: 12.5,
  reference: 'receipt #42',
});
assert(
  oneOff.status === 201 && oneOff.body.amount === 25 && oneOff.body.amount_confirmed === true,
  'one-off charge: 2 x $12.50 = $25, confirmed'
);

// Monthly on the 1st, starting two months back: 3 occurrences are due today.
const now = new Date();
const startMonth = new Date(now.getFullYear(), now.getMonth() - 2, 1);
const pad2 = (n) => String(n).padStart(2, '0');
const startDate = `${startMonth.getFullYear()}-${pad2(startMonth.getMonth() + 1)}-01`;
const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
const expectedNext = `${nextMonth.getFullYear()}-${pad2(nextMonth.getMonth() + 1)}-01`;

const schedule = await req('POST', '/api/recurring-charges', {
  client_id: clientId,
  description: 'DigitalOcean hosting',
  unit_amount: 40,
  frequency: 'monthly',
  day_of_month: 1,
  start_date: startDate,
});
assert(
  schedule.status === 201 && schedule.body.next_date === startDate,
  `recurring schedule created (next ${schedule.body.next_date})`
);

const run = await req('POST', '/api/recurring-charges/run');
const runAgain = await req('POST', '/api/recurring-charges/run');
const generated = (await req('GET', `/api/charges?client_id=${clientId}&billed=false`)).body.filter(
  (c) => c.recurring_charge_id === schedule.body.id
);
assert(
  generated.length === 3 && generated.every((c) => c.amount === 40 && !c.amount_confirmed),
  `generation made 3 estimated $40 charges (got ${generated.length}, run created ${run.body.created})`
);
assert(runAgain.body.created === 0, 'generation is idempotent');
const schedAfter = (await req('GET', '/api/recurring-charges')).body.find(
  (s) => s.id === schedule.body.id
);
assert(schedAfter?.next_date === expectedNext, `next_date advanced to ${expectedNext}`);

const actual = await req('PATCH', `/api/charges/${generated[0].id}`, { unit_amount: 42.17 });
assert(
  actual.status === 200 && actual.body.amount === 42.17 && actual.body.amount_confirmed === true,
  'editing a generated amount confirms it'
);
const repriced = await req('PATCH', `/api/recurring-charges/${schedule.body.id}`, {
  unit_amount: 45,
});
const stillForty = (await req('GET', `/api/charges?client_id=${clientId}&billed=false`)).body.find(
  (c) => c.id === generated[1].id
);
assert(
  repriced.body.unit_amount === 45 && stillForty?.amount === 40,
  'repricing a schedule leaves generated charges alone'
);

const empty = await req('POST', '/api/invoices', { client_id: clientId });
assert(empty.status === 400, 'invoice with no items is 400');

const chargeIds = [oneOff.body.id, ...generated.map((c) => c.id)];
const mixed = await req('POST', '/api/invoices', {
  client_id: clientId,
  entry_ids: [manual.body.id],
  charge_ids: chargeIds,
});
// $300 time + $25 one-off + $42.17 + $40 + $40 recurring
assert(mixed.status === 201, 'create mixed invoice');
assert(mixed.body.total === 447.17, `mixed invoice total $447.17 (got ${mixed.body.total})`);
assert(
  mixed.body.charges?.length === 4 &&
    mixed.body.charge_count === 4 &&
    mixed.body.time_subtotal === 300 &&
    mixed.body.charges_subtotal === 147.17,
  'mixed invoice lists 4 charges with subtotals'
);

const editBilledCharge = await req('PATCH', `/api/charges/${oneOff.body.id}`, {
  description: 'tamper',
});
assert(editBilledCharge.status === 409, 'editing a billed charge is 409');
const rebillCharge = await req('POST', '/api/invoices', {
  client_id: clientId,
  charge_ids: [oneOff.body.id],
});
assert(rebillCharge.status === 409, 'double-billing a charge is 409');

const mixedPdf = await req('GET', `/api/invoices/${mixed.body.id}/pdf`);
assert(mixedPdf.status === 200, 'mixed invoice PDF renders');

await req('DELETE', `/api/invoices/${mixed.body.id}`);
const chargesAfterVoid = await req('GET', `/api/charges?client_id=${clientId}&billed=false`);
assert(
  chargeIds.every((id) => chargesAfterVoid.body.some((c) => c.id === id)),
  'voiding returns charges to unbilled'
);

// cleanup charges + schedule (generated charges survive schedule deletion)
await req('DELETE', `/api/recurring-charges/${schedule.body.id}`);
for (const c of chargesAfterVoid.body) await req('DELETE', `/api/charges/${c.id}`);
const chargesLeft = await req('GET', `/api/charges?client_id=${clientId}`);
assert(chargesLeft.body.length === 0, 'cleanup: charges deleted');

// cleanup: delete entries, archive client
for (const e of afterVoid.body) await req('DELETE', `/api/entries/${e.id}`);
const remaining = await req('GET', `/api/entries?client_id=${clientId}`);
assert(remaining.body.length === 0, 'cleanup: entries deleted');
await req('PATCH', `/api/clients/${clientId}`, { archived: true });

console.log(failures === 0 ? '\nall smoke tests passed' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
