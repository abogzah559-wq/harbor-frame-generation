/** A size or a name in Latin letters inside an Arabic line: the invisible marks keep
 *  it together, so that "1.68 GB" is not drawn as "GB 1.68". */
export const isolate = (text: string): string => (text ? `\u2068${text}\u2069` : text);
