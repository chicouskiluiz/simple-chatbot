export function withComplement(prompt: string, complement: string): string {
  const base = prompt.trim();
  const extra = complement.trim();
  if (!extra || base.endsWith(extra)) return base;
  if (!base) return extra;
  return /[.,;:!?]$/.test(base) ? `${base} ${extra}` : `${base}, ${extra}`;
}
