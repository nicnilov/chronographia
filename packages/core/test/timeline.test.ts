import { describe, expect, it } from "vitest";
import { createTimeline } from "@chronographia/core";

describe("Timeline", () => {
  it("mounts into its container and is removed on destroy", () => {
    const container = document.createElement("div");
    document.body.append(container);

    const timeline = createTimeline({ container });

    expect(container.querySelector(".chronographia-timeline")).not.toBeNull();

    timeline.destroy();

    expect(container.querySelector(".chronographia-timeline")).toBeNull();
  });
});
