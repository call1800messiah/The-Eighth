/** Render cloned fixture markup at a real media-query width with the test app's styles. */
export function withViewport(width: number, check: (doc: Document) => void): void {
  const frame = document.createElement('iframe');
  frame.style.border = '0';
  frame.width = String(width);
  frame.height = '900';
  document.body.append(frame);
  try {
    const doc = frame.contentDocument!;
    const style = doc.createElement('style');
    style.textContent = Array.from(document.styleSheets)
      .filter(sheet => !sheet.href || new URL(sheet.href).origin === location.origin)
      .flatMap(sheet => Array.from(sheet.cssRules, rule => rule.cssText)).join('\n');
    doc.head.append(style);
    check(doc);
  } finally {
    frame.remove();
  }
}
