/** JSON reporter: stable 2-space JSON with a trailing newline. */
export function renderJson(report) {
  return `${JSON.stringify(report, null, 2)}\n`;
}
