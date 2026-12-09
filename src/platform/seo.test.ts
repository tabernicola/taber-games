import { describe, expect, it } from "vitest";
import { seoLinks } from "./seo";

describe("seoLinks", () => {
  it("uses the current language and normalized path for canonical and alternates", () => {
    expect(seoLinks({ lang: "en", path: "/eternity-ii/" })).toEqual([
      {
        rel: "canonical",
        href: "https://taber-games.lovable.app/en/eternity-ii",
      },
      {
        rel: "alternate",
        hrefLang: "eu",
        href: "https://taber-games.lovable.app/eus/eternity-ii",
      },
      {
        rel: "alternate",
        hrefLang: "es",
        href: "https://taber-games.lovable.app/es/eternity-ii",
      },
      {
        rel: "alternate",
        hrefLang: "en",
        href: "https://taber-games.lovable.app/en/eternity-ii",
      },
    ]);
  });

  it("builds language-prefixed home links without a trailing slash", () => {
    expect(seoLinks({ lang: "es", path: "/" })[0]).toEqual({
      rel: "canonical",
      href: "https://taber-games.lovable.app/es",
    });
  });
});
