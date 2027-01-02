import { describe, expect, it } from "vitest";
import { sampleItems, sampleTagsBySlug } from "../src/sample-dataset.ts";

describe("sample dataset", () => {
  it("gives Tags only to sample Items that exist, so a misspelt slug cannot pass unnoticed", () => {
    const slugs = new Set(sampleItems.map((item) => item.data?.slug));

    expect(Object.keys(sampleTagsBySlug).filter((slug) => !slugs.has(slug))).toEqual([]);
  });
});
