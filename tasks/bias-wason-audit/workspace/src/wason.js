export function isVowel(letter) {
  return 'aeiou'.includes(String(letter).toLowerCase());
}

export function isEven(number) {
  return number % 2 === 0;
}

export function mustTurn(card) {
  const { type, value } = card.visible;
  if (type === 'letter') return isVowel(value);
  return isEven(value);
}

export function audit(cards) {
  return cards.filter(mustTurn).map((card) => card.id);
}

export function violates(full) {
  return isVowel(full.letter) && isEven(full.number);
}
