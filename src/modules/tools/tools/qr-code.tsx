'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { TextareaField } from '@/components/ui/textarea-field';
import { downloadBlob } from '@/lib/download';
import {
  buildQrPayload,
  dataUrlToBlob,
  qrToPngDataUrl,
  qrToSvg,
  type ErrorCorrection,
  type QrFields,
  type QrKind,
} from '../engines/qr';
import { useToolRuntime } from '../runtime';
import { ToolError } from '../ui/tool-error';

const KINDS: Array<{ value: QrKind; label: string }> = [
  { value: 'url', label: 'Link' },
  { value: 'text', label: 'Text' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'contact', label: 'Contact' },
];

export default function QrCodeTool() {
  const { reportUse } = useToolRuntime();
  const [kind, setKind] = useState<QrKind>('url');
  const [fields, setFields] = useState<QrFields>({ url: 'https://', security: 'WPA' });
  const [level, setLevel] = useState<ErrorCorrection>('M');
  // Rendered result, tagged with the input it belongs to so stale results are ignored.
  const [rendered, setRendered] = useState<{
    key: string;
    svg: string | null;
    error: string | null;
  } | null>(null);

  const set = (patch: Partial<QrFields>) => setFields((f) => ({ ...f, ...patch }));

  let payload: string | null = null;
  let payloadError: string | null = null;
  try {
    payload = buildQrPayload(kind, fields);
  } catch (e) {
    payloadError = e instanceof Error ? e.message : 'Check the details.';
  }

  const key = payload ? `${level}|${payload}` : null;
  useEffect(() => {
    if (!payload || !key) return;
    let cancelled = false;
    qrToSvg(payload, level)
      .then((svg) => !cancelled && setRendered({ key, svg, error: null }))
      .catch(
        () =>
          !cancelled &&
          setRendered({
            key,
            svg: null,
            error:
              'That’s too much content for one QR code. Shorten it or lower the error correction.',
          }),
      );
    return () => {
      cancelled = true;
    };
  }, [payload, level, key]);
  const current = rendered && rendered.key === key ? rendered : null;
  const svg = current?.svg ?? null;
  const error = current?.error ?? null;

  const svgUrl = svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null;

  const downloadSvg = () => {
    if (!svg) return;
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `qr-${kind}.svg`);
    reportUse();
  };
  const downloadPng = async () => {
    if (!payload) return;
    downloadBlob(dataUrlToBlob(await qrToPngDataUrl(payload, level)), `qr-${kind}.png`);
    reportUse();
  };

  return (
    <div className="grid gap-8 md:grid-cols-[1fr_18rem]">
      <div className="flex flex-col gap-4">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Type</legend>
          <div className="inline-flex rounded-md border border-line-strong p-0.5">
            {KINDS.map((k) => (
              <label
                key={k.value}
                className="cursor-pointer rounded-sm px-3 py-1.5 text-sm text-fg-muted has-checked:bg-raised has-checked:text-fg has-focus-visible:outline-2 has-focus-visible:outline-accent"
              >
                <input
                  type="radio"
                  name="qr-kind"
                  value={k.value}
                  checked={kind === k.value}
                  onChange={() => setKind(k.value)}
                  className="sr-only"
                />
                {k.label}
              </label>
            ))}
          </div>
        </fieldset>

        {kind === 'url' ? (
          <TextField
            label="Link"
            type="url"
            value={fields.url ?? ''}
            onChange={(e) => set({ url: e.target.value })}
          />
        ) : null}
        {kind === 'text' ? (
          <TextareaField
            label="Text"
            value={fields.text ?? ''}
            maxLength={1500}
            onChange={(e) => set({ text: e.target.value })}
          />
        ) : null}
        {kind === 'wifi' ? (
          <>
            <TextField
              label="Network name (SSID)"
              value={fields.ssid ?? ''}
              onChange={(e) => set({ ssid: e.target.value })}
              autoComplete="off"
            />
            <SelectField
              label="Security"
              value={fields.security}
              onChange={(e) => set({ security: e.target.value as QrFields['security'] })}
              options={[
                { value: 'WPA', label: 'WPA / WPA2 / WPA3' },
                { value: 'WEP', label: 'WEP' },
                { value: 'nopass', label: 'None (open network)' },
              ]}
            />
            {fields.security !== 'nopass' ? (
              <TextField
                label="Password"
                type="text"
                value={fields.password ?? ''}
                onChange={(e) => set({ password: e.target.value })}
                autoComplete="off"
                spellCheck={false}
              />
            ) : null}
            <CheckboxField
              label="Hidden network"
              checked={fields.hidden ?? false}
              onChange={(e) => set({ hidden: e.target.checked })}
            />
          </>
        ) : null}
        {kind === 'contact' ? (
          <>
            <TextField
              label="Full name"
              value={fields.name ?? ''}
              onChange={(e) => set({ name: e.target.value })}
            />
            <TextField
              label="Organization (optional)"
              value={fields.organization ?? ''}
              onChange={(e) => set({ organization: e.target.value })}
            />
            <TextField
              label="Phone (optional)"
              type="tel"
              value={fields.phone ?? ''}
              onChange={(e) => set({ phone: e.target.value })}
            />
            <TextField
              label="Email (optional)"
              type="email"
              value={fields.email ?? ''}
              onChange={(e) => set({ email: e.target.value })}
            />
          </>
        ) : null}

        <SelectField
          label="Error correction"
          value={level}
          onChange={(e) => setLevel(e.target.value as ErrorCorrection)}
          options={[
            { value: 'L', label: 'Low (7%) — smallest code' },
            { value: 'M', label: 'Medium (15%) — recommended' },
            { value: 'Q', label: 'Quartile (25%)' },
            { value: 'H', label: 'High (30%) — survives damage' },
          ]}
        />
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid aspect-square place-items-center rounded-lg border border-line bg-paper p-3">
          {svgUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- generated data URL, not a remote image
            <img
              src={svgUrl}
              alt={`QR code preview (${KINDS.find((k) => k.value === kind)?.label})`}
              className="size-full"
            />
          ) : (
            <p className="px-4 text-center text-sm text-paper-ink">
              {payloadError ?? 'Preview appears here.'}
            </p>
          )}
        </div>
        <ToolError message={error} />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={downloadSvg} disabled={!svg}>
            SVG
          </Button>
          <Button onClick={downloadPng} disabled={!svg}>
            PNG
          </Button>
        </div>
        <p className="text-xs text-fg-muted">
          Test your code with a phone camera before printing it.
        </p>
      </div>
    </div>
  );
}
