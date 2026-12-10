/** Aceita vírgula ou ponto decimal ("4,85" / "4.85"). Vazio ou inválido → null. */
export function parseDecimal(raw: string): number | null {
  const t = raw.trim().replace(',', '.')
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function formatDecimal(n: number): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })
}

/** true se algum campo foi preenchido com algo que não é número. */
export function hasInvalidDecimal(values: string[]): boolean {
  return values.some((v) => v.trim() !== '' && parseDecimal(v) == null)
}
