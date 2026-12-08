import { describe, expect, it } from "vite-plus/test";
import { titleFromTemplate } from "./title.ts";

describe("titleFromTemplate", () => {
  const template = "%s · Superbia";

  it("puts the title in the template", () => {
    expect(
      titleFromTemplate({ title: "Sunday", template, siteName: "Superbia" }),
    ).toBe("Sunday · Superbia");
  });

  it("uses the site name when there's no title", () => {
    expect(
      titleFromTemplate({ title: undefined, template, siteName: "Superbia" }),
    ).toBe("Superbia");
    expect(
      titleFromTemplate({ title: "", template, siteName: "Superbia" }),
    ).toBe("Superbia");
  });

  it("leaves the title out without a site name", () => {
    expect(
      titleFromTemplate({ title: undefined, template, siteName: undefined }),
    ).toBeNull();
  });
});
