import { afterEach, describe, expect, it, vi } from "vitest";
import { trackConversion } from "@/components/google-analytics";

afterEach(() => vi.unstubAllGlobals());

describe("trackConversion", () => {
  it("does not queue events until analytics consent is enabled", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", { gtag, eycAnalyticsAllowed: false });

    expect(trackConversion("generate_lead", { form_type: "contact" })).toBe(
      false,
    );
    expect(gtag).not.toHaveBeenCalled();
  });

  it("queues events only while analytics consent is enabled", () => {
    const gtag = vi.fn();
    vi.stubGlobal("window", { gtag, eycAnalyticsAllowed: true });

    expect(trackConversion("generate_lead", { form_type: "contact" })).toBe(
      true,
    );
    expect(gtag).toHaveBeenCalledWith("event", "generate_lead", {
      form_type: "contact",
    });
  });
});
