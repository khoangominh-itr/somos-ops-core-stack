export function stringFormat(
  str: string,
  vars: Record<string, string>,
): string {
  let option,
    regex,
    formatted = str;
  for (option in vars) {
    regex = new RegExp('\\${' + option + '}', 'g');
    formatted = formatted.replace(regex, vars[option]);
  }
  return formatted;
}
