const TEXT_SPACING = `
  * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
  p, li, dd, dt { margin-bottom: 2em !important; }
`;

export function applyTextSpacing(): HTMLStyleElement {
  const style = document.createElement('style');
  style.textContent = TEXT_SPACING;
  document.head.append(style);
  return style;
}
