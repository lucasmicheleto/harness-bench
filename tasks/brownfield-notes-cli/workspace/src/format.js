export function formatNote(note) {
  return `#${note.id} ${note.text}`;
}

export function formatList(notes) {
  if (notes.length === 0) return 'No notes.';
  return notes.map(formatNote).join('\n');
}
