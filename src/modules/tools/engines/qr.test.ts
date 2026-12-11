import { buildQrPayload, dataUrlToBlob, escapeVcard, escapeWifi, qrToSvg } from './qr';

describe('QR payloads', () => {
  it('accepts only http(s) links', () => {
    expect(buildQrPayload('url', { url: ' https://omnix.app/x ' })).toBe('https://omnix.app/x');
    expect(() => buildQrPayload('url', { url: 'javascript:alert(1)' })).toThrow(
      new Error('Enter a full link starting with https://'),
    );
    expect(() => buildQrPayload('url', { url: 'omnix.app' })).toThrow();
  });

  it('builds Wi-Fi codes with escaping', () => {
    expect(escapeWifi('a;b,c:d"e\\f')).toBe('a\\;b\\,c\\:d\\"e\\\\f');
    expect(
      buildQrPayload('wifi', { ssid: 'Home;5G', password: 'p:w', security: 'WPA', hidden: true }),
    ).toBe('WIFI:T:WPA;S:Home\\;5G;P:p\\:w;H:true;;');
    expect(buildQrPayload('wifi', { ssid: 'Cafe', security: 'nopass' })).toBe(
      'WIFI:T:nopass;S:Cafe;;',
    );
    expect(() => buildQrPayload('wifi', { ssid: 'Home', security: 'WPA' })).toThrow('password');
  });

  it('builds vCards with escaping', () => {
    expect(escapeVcard('A, B; C\nD')).toBe('A\\, B\\; C\\nD');
    expect(buildQrPayload('contact', { name: 'Ada Lovelace', email: 'ada@example.com' })).toBe(
      'BEGIN:VCARD\nVERSION:3.0\nFN:Ada Lovelace\nEMAIL:ada@example.com\nEND:VCARD',
    );
    expect(() => buildQrPayload('contact', { name: ' ' })).toThrow('name');
  });

  it('limits text length', () => {
    expect(() => buildQrPayload('text', { text: 'x'.repeat(1501) })).toThrow('1,500');
  });

  it('renders SVG markup', async () => {
    const svg = await qrToSvg('https://omnix.app', 'M');
    expect(svg).toMatch(/^<svg[\s\S]*<\/svg>\s*$/);
  });

  it('decodes data URLs without a network request', async () => {
    const blob = dataUrlToBlob('data:image/png;base64,aGk=');
    expect(blob.type).toBe('image/png');
    expect(await blob.text()).toBe('hi');
  });
});
