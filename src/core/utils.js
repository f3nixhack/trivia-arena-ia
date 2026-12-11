/**
 * Utilidades compartidas Unicode-safe para todas las apps de F3nix Hub.
 */
export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getInitial(name, fallback = 'J') {
  const first = Array.from(String(name ?? '').trim())[0];
  return first ? first.toUpperCase() : fallback;
}

export function formatNum(n) {
  return Number(n || 0).toLocaleString('es-AR');
}
