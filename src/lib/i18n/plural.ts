/**
 * Arabic counts a noun in four shapes. An Arabic entry writes them as
 *
 *   {n|حلقة وحدة|حلقتين|# حلقات|# حلقة}
 *
 * for one, two, 3–10 and 11 or more (# is the number itself). 103–110 go with
 * 3–10, and 0, 100, 101 and 102 with the last shape, as in plain Arabic.
 */
const FORMS = /\{(\w+)\|([^{}|]*)\|([^{}|]*)\|([^{}|]*)\|([^{}|]*)\}/g;

export function pluralShape(count: number): 0 | 1 | 2 | 3 {
  const n = Math.abs(count);
  if (n === 1) return 0;
  if (n === 2) return 1;
  const tail = n % 100;
  return Number.isInteger(n) && tail >= 3 && tail <= 10 ? 2 : 3;
}

/**
 * Films and series are a "she" in Arabic, and so is a kind that describes them:
 *
 *   أفلام {genre+ة}   رعب → أفلام رعب, وثائقي → أفلام وثائقية
 */
const AGREES = /\{(\w+)\+ة\}/g;
/** A single word that ends like an adjective; these two are names. */
const DESCRIBES = /^(?!إيتشي$|جوسي$)[\u0600-\u06ff]{3,}ي$/;

export function fillAgreement(template: string, vars: Record<string, string | number>): string {
  if (!template.includes("+ة}")) return template;
  return template.replace(AGREES, (whole, name: string) => {
    const value = vars[name];
    if (value === undefined) return whole;
    return DESCRIBES.test(String(value)) ? `${value}ة` : String(value);
  });
}

export function fillPlurals(template: string, vars: Record<string, string | number>): string {
  if (!template.includes("|")) return template;
  return template.replace(FORMS, (whole, name: string, ...shapes: string[]) => {
    const value = vars[name];
    if (value === undefined) return whole;
    const count = Number(String(value).replace(/,/g, ""));
    return shapes[Number.isNaN(count) ? 3 : pluralShape(count)].split("#").join(String(value));
  });
}
