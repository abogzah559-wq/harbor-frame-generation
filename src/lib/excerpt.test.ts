import { expect, it } from "vitest";
import { excerpt } from "./excerpt";

it("ends with a sentence, never with dots", () => {
  expect(excerpt(" A short one. ", 40)).toBe("A short one.");
  expect(excerpt("One is here. Two is here. Three goes on and on", 30)).toBe("One is here. Two is here.");
  expect(excerpt("هل عاد؟ نعم عاد قبل الفجر بقليل", 12)).toBe("هل عاد؟");
  expect(excerpt("no end in sight for this text at all", 12)).toBe("no end in si");
});
