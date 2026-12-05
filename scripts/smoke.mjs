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

// payment tracking
{
  const inv = invoice.body;
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
  assert(inv.status === 'draft' && inv.days_overdue === 0, `new invoice is draft (got ${inv.status})`);
  assert(daysBetween(inv.issue_date, inv.due_date) === 30, 'default terms are Net 30');

  const sent = await req('PATCH', `/api/invoices/${inv.id}`, { sent: true });
  assert(sent.status === 200 && sent.body.status === 'sent' && sent.body.sent_at, 'mark sent');

  const past = await req('PATCH', `/api/invoices/${inv.id}`, { due_date: '2000-01-01' });
  assert(past.status === 400, 'due date before issue date is 400');

  const paid = await req('PATCH', `/api/invoices/${inv.id}`, { paid: true });
  assert(paid.status === 200 && paid.body.status === 'paid' && paid.body.paid_on === inv.issue_date, 'mark paid (defaults to today)');

  const voidPaid = await req('DELETE', `/api/invoices/${inv.id}`);
  assert(voidPaid.status === 409, 'voiding a paid invoice is 409');

  const unpaid = await req('PATCH', `/api/invoices/${inv.id}`, { paid: false });
  assert(unpaid.status === 200 && unpaid.body.status === 'sent' && unpaid.body.paid_on === null, 'mark unpaid');
}

// void
const voided = await req('DELETE', `/api/invoices/${invoice.body.id}`);
assert(voided.status === 204, 'void invoice');
const afterVoid = await req('GET', `/api/entries?client_id=${clientId}&billed=false`);
assert(
  afterVoid.body.filter((e) => e.ended_at).length === 4,
  'voiding returns entries to unbilled'
);

// cleanup: delete entries, archive client
for (const e of afterVoid.body) await req('DELETE', `/api/entries/${e.id}`);
const remaining = await req('GET', `/api/entries?client_id=${clientId}`);
assert(remaining.body.length === 0, 'cleanup: entries deleted');
await req('PATCH', `/api/clients/${clientId}`, { archived: true });

console.log(failures === 0 ? '\nall smoke tests passed' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
