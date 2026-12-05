import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BusinessSettings } from '@shared';
import { api } from '../api';
import { fmtDate } from '../lib/format';
import { Field, Icon, useToast } from '../components/ui';

type Draft = {
  business_name: string;
  business_address: string;
  business_email: string;
  business_phone: string;
  tax_id: string;
  payment_instructions: string;
  invoice_footer: string;
  invoice_prefix: string;
  default_terms_days: string;
};

const toDraft = (s: BusinessSettings): Draft => ({
  business_name: s.business_name,
  business_address: s.business_address ?? '',
  business_email: s.business_email ?? '',
  business_phone: s.business_phone ?? '',
  tax_id: s.tax_id ?? '',
  payment_instructions: s.payment_instructions ?? '',
  invoice_footer: s.invoice_footer ?? '',
  invoice_prefix: s.invoice_prefix,
  default_terms_days: String(s.default_terms_days),
});

const PREFIX_RE = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;

export function SettingsPage() {
  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: api.settings.get,
  });

  return (
    <div className="view-inner fadein">
      <div className="phead">
        <div>
          <div className="eyebrow">Business</div>
          <h1>Settings</h1>
          <p>Who you are on paper. These details brand every invoice PDF you send.</p>
        </div>
      </div>

      {isLoading || !settings ? (
        <div className="panel empty">{isLoading ? 'Loading…' : 'Could not load settings.'}</div>
      ) : (
        // Re-key on save so the form re-seeds from the server's normalised values.
        <SettingsForm key={settings.updated_at} settings={settings} />
      )}
    </div>
  );
}

function SettingsForm({ settings }: { settings: BusinessSettings }) {
  const qc = useQueryClient();
  const toast = useToast();
  const initial = toDraft(settings);
  const [draft, setDraft] = useState<Draft>(initial);
  const set = (k: keyof Draft) => (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => setDraft((d) => ({ ...d, [k]: e.target.value }));

  const dirty = (Object.keys(draft) as (keyof Draft)[]).some((k) => draft[k] !== initial[k]);
  const terms = Number(draft.default_terms_days);
  const prefix = draft.invoice_prefix.trim();
  const errors = {
    business_name: !draft.business_name.trim() ? 'Required' : null,
    invoice_prefix: !PREFIX_RE.test(prefix) || prefix.length > 12
      ? 'Letters, digits and dashes (max 12)'
      : null,
    default_terms_days:
      draft.default_terms_days === '' || !Number.isInteger(terms) || terms < 0 || terms > 365
        ? 'Whole days, 0–365'
        : null,
  };
  const valid = !Object.values(errors).some(Boolean);

  const save = useMutation({
    mutationFn: () =>
      api.settings.update({
        business_name: draft.business_name.trim(),
        business_address: draft.business_address || null,
        business_email: draft.business_email || null,
        business_phone: draft.business_phone || null,
        tax_id: draft.tax_id || null,
        payment_instructions: draft.payment_instructions || null,
        invoice_footer: draft.invoice_footer || null,
        invoice_prefix: prefix,
        default_terms_days: terms,
      }),
    onSuccess: (saved) => {
      qc.setQueryData(['settings'], saved);
      toast('Settings saved');
    },
    onError: (err) => alert(err.message),
  });

  const submit = () => {
    if (valid && dirty) save.mutate();
  };

  return (
    <div className="settings-grid">
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="panel-head">
          <h3>Business details</h3>
          <span className="ph-meta">shown in the invoice header</span>
        </div>
        <div className="panel-pad form-grid">
          <Field label="Business name" span>
            <input
              className="inp"
              required
              value={draft.business_name}
              onChange={set('business_name')}
            />
            {errors.business_name && <span className="field-err">{errors.business_name}</span>}
          </Field>
          <Field label="Address" opt="optional" span>
            <textarea
              className="inp"
              rows={3}
              value={draft.business_address}
              onChange={set('business_address')}
              placeholder={'123 Main St\nSpringfield, ST 00000'}
            />
          </Field>
          <Field label="Email" opt="optional">
            <input
              className="inp"
              type="email"
              value={draft.business_email}
              onChange={set('business_email')}
            />
          </Field>
          <Field label="Phone" opt="optional">
            <input className="inp" value={draft.business_phone} onChange={set('business_phone')} />
          </Field>
          <Field label="Tax ID" opt="EIN / SSN">
            <input className="inp mono" value={draft.tax_id} onChange={set('tax_id')} />
          </Field>
        </div>

        <div className="panel-head" style={{ borderTop: '1px solid var(--line)' }}>
          <h3>Invoicing</h3>
          <span className="ph-meta">numbering, terms, payment</span>
        </div>
        <div className="panel-pad form-grid">
          <Field label="Invoice prefix" opt={`${prefix || '…'}-YYYY-NNNN`}>
            <input
              className="inp mono"
              value={draft.invoice_prefix}
              onChange={set('invoice_prefix')}
              maxLength={12}
            />
            {errors.invoice_prefix ? (
              <span className="field-err">{errors.invoice_prefix}</span>
            ) : (
              <span className="field-help">Applies to new invoices; existing numbers are kept.</span>
            )}
          </Field>
          <Field label="Default terms" opt="days">
            <input
              className="inp mono"
              type="number"
              min={0}
              max={365}
              step={1}
              value={draft.default_terms_days}
              onChange={set('default_terms_days')}
            />
            {errors.default_terms_days ? (
              <span className="field-err">{errors.default_terms_days}</span>
            ) : (
              <span className="field-help">
                Used as the default payment terms (Net {terms}) for new invoices.
              </span>
            )}
          </Field>
          <Field label="Payment instructions" opt="ACH · Venmo · check" span>
            <textarea
              className="inp"
              rows={4}
              value={draft.payment_instructions}
              onChange={set('payment_instructions')}
              placeholder={'ACH: Bank name, routing 000000000, account 0000000\nChecks payable to …'}
            />
          </Field>
          <Field label="Invoice footer" opt="bottom of every invoice" span>
            <textarea
              className="inp"
              rows={2}
              value={draft.invoice_footer}
              onChange={set('invoice_footer')}
              placeholder="Thank you for your business!"
            />
          </Field>
        </div>

        <div className="settings-actions">
          <span className="faint">
            {dirty ? 'Unsaved changes' : `Last saved ${fmtDate(settings.updated_at)}`}
          </span>
          <button
            type="button"
            className="btn ghost"
            disabled={!dirty || save.isPending}
            onClick={() => setDraft(initial)}
          >
            Reset
          </button>
          <button
            type="submit"
            className="btn primary"
            disabled={!dirty || !valid || save.isPending}
          >
            <Icon name="check" size={15} />
            Save settings
          </button>
        </div>
      </form>

      <InvoicePreview draft={draft} />
    </div>
  );
}

/** A small paper mock of the PDF header and footer, updated as you type. */
function InvoicePreview({ draft }: { draft: Draft }) {
  const year = new Date().getFullYear();
  const prefix = draft.invoice_prefix.trim() || 'TW';
  const fromLines = [
    ...draft.business_address.split(/\r?\n/),
    draft.business_email,
    draft.business_phone,
    draft.tax_id && `Tax ID: ${draft.tax_id}`,
  ].filter((l) => l && l.trim());

  return (
    <aside className="settings-preview">
      <div className="section-title">Live preview</div>
      <div className="paper">
        <div className="paper-head">
          <div>
            <div className="paper-brand">{draft.business_name || 'Business name'}</div>
            {fromLines.map((l, i) => (
              <div key={i} className="paper-line">
                {l}
              </div>
            ))}
          </div>
          <div className="paper-meta">
            <div className="paper-k">INVOICE</div>
            <div className="paper-num">
              {prefix}-{year}-0001
            </div>
            <div className="paper-line">Issued {fmtDate(new Date().toISOString())}</div>
          </div>
        </div>
        <div className="paper-k">BILL TO</div>
        <div className="paper-skel" style={{ width: '42%' }} />
        <div className="paper-skel" style={{ width: '30%' }} />
        <div className="paper-rule" />
        <div className="paper-skel" style={{ width: '88%' }} />
        <div className="paper-skel" style={{ width: '76%' }} />
        <div className="paper-skel" style={{ width: '82%' }} />
        {draft.payment_instructions.trim() && (
          <>
            <div className="paper-k" style={{ marginTop: 16 }}>
              PAYMENT INSTRUCTIONS
            </div>
            <div className="paper-line pre">{draft.payment_instructions}</div>
          </>
        )}
        {draft.invoice_footer.trim() && (
          <div className="paper-footer">{draft.invoice_footer}</div>
        )}
      </div>
    </aside>
  );
}
