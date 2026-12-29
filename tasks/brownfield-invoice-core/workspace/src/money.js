export function roundHalfUp(value) {
  return Math.floor(value + 0.5);
}

export function formatBRL(cents) {
  return `R$ ${(cents / 100).toFixed(2)}`;
}
