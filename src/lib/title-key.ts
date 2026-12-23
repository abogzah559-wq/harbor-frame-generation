/**
 * A title brought down to its letters and digits, for telling whether two names
 * are the same. Letters of every script count: with a-z alone each Arabic title
 * would come out empty, and all of them would pass for one.
 */
export const titleKey = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
