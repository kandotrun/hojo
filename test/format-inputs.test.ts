import { expect, it } from "vitest";
import { compactArea } from "../src/format.js";

it("deduplicate full-width comma separated subsidy areas", () => {
  expect(compactArea("東京都，東京都，大阪府")).toBe("東京都・大阪府");
  expect(compactArea("東京都，全国")).toBe("全国");
});
