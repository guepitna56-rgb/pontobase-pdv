export type BarcodeStandardPreference = 'auto' | 'EAN13' | 'CODE128';

export function computeEan13CheckDigit(digits12: string): string {
  const clean = digits12.replace(/\D/g, '').slice(0, 12).padStart(12, '0');
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const num = Number(clean[i]);
    sum += i % 2 === 0 ? num : num * 3;
  }
  const mod = sum % 10;
  return String(mod === 0 ? 0 : 10 - mod);
}

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  return computeEan13CheckDigit(code.slice(0, 12)) === code[12];
}

export function isValidEan8(code: string): boolean {
  if (!/^\d{8}$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const num = Number(code[i]);
    sum += i % 2 === 0 ? num * 3 : num;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(code[7]);
}

export function generateValidEan13(prefix = '789'): string {
  const cleanPrefix = prefix.replace(/\D/g, '').slice(0, 6) || '789';
  let body = cleanPrefix;
  while (body.length < 12) {
    body += Math.floor(Math.random() * 10).toString();
  }
  const digits12 = body.slice(0, 12);
  return `${digits12}${computeEan13CheckDigit(digits12)}`;
}

export function resolveBarcodeFormat(
  rawValue: string,
  preference: BarcodeStandardPreference
): { format: 'EAN13' | 'EAN8' | 'CODE128'; value: string } {
  const trimmed = rawValue.trim() || '0000';

  if (preference === 'CODE128') {
    return { format: 'CODE128', value: trimmed };
  }

  if (preference === 'EAN13') {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length === 12) {
      return { format: 'EAN13', value: `${digits}${computeEan13CheckDigit(digits)}` };
    }
    if (digits.length === 13 && isValidEan13(digits)) {
      return { format: 'EAN13', value: digits };
    }
    if (digits.length > 0 && digits.length < 12) {
      const padded = digits.padStart(12, '0');
      return { format: 'EAN13', value: `${padded}${computeEan13CheckDigit(padded)}` };
    }
    return { format: 'CODE128', value: trimmed };
  }

  // Automatic detection
  if (isValidEan13(trimmed)) {
    return { format: 'EAN13', value: trimmed };
  }
  if (/^\d{12}$/.test(trimmed)) {
    return { format: 'EAN13', value: `${trimmed}${computeEan13CheckDigit(trimmed)}` };
  }
  if (isValidEan8(trimmed)) {
    return { format: 'EAN8', value: trimmed };
  }
  return { format: 'CODE128', value: trimmed };
}
