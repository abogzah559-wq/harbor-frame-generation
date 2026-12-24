import { describe, expect, it } from "vitest";
import { composeRowName, rowNameNow } from "./row-names";

describe("composeRowName", () => {
  it("knows the names add-ons give their rows", () => {
    expect(composeRowName("Popular Movies")).toBe("أفلام شائعة");
    expect(composeRowName("Trending TV Shows")).toBe("مسلسلات رائجة");
    expect(composeRowName("Top Rated Series")).toBe("أعلى المسلسلات تقييمًا");
    expect(composeRowName("Upcoming Anime")).toBe("أنمي قادم");
    expect(composeRowName("Top Anime Movies")).toBe("أفضل أفلام الأنمي");
    expect(composeRowName("TV Shows")).toBe("المسلسلات");
    expect(composeRowName("RT: Fresh TV Shows")).toBe("روتن توميتوز: مسلسلات أعجبت النقّاد");
    expect(composeRowName("IMDb - Popular Movies")).toBe("IMDb: أفلام شائعة");
    expect(composeRowName("Marathons & Sagas")).toBe("ماراثونات وسلاسل طويلة");
  });

  it("leaves what it does not know to the translator", () => {
    for (const name of ["Shahid VIP", "Weird Westerns", "Fresh", "Popular with my friends", "Harbor: Popular Movies"]) expect(composeRowName(name)).toBeNull();
  });
});

describe("rowNameNow", () => {
  it("translates the halves of a name joined with a dot", () => {
    expect(rowNameNow("Tonight · Date Night")).toMatch(/^الليلة · [\u0600-\u06ff ]+$/);
    expect(rowNameNow("Tonight · Something unheard of")).toBe("Tonight · Something unheard of");
  });

  it("keeps the words of the user", () => {
    expect(rowNameNow("Popular Movies", true)).toBe("Popular Movies");
  });
});
