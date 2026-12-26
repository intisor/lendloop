import { describe, expect, it } from "vitest";
import { discloseListingLocation, formatPickupWhatsAppCard } from "../src/lib/geoDisclosure";

const sample = {
  cell_res7: "g7:161:115",
  cell_res9: "g9:4029:2885",
  zone: "Akure / Oja Oba",
  raw_anchor_text: "Beside Zenith Bank gate",
  human_proxy_cue: "Ask Baba Security at the black gate",
  approach_note: "Approach from Fiwasaye junction",
  delegated_short_url: "https://i.intitech.dev/d/loan99",
  friction_tags: ["bike_restricted"],
  expires_at_utc_ms: 2_000_000,
};

describe("geoDisclosure", () => {
  it("hides exact landmark and pin link from public_hex viewers", () => {
    const res = discloseListingLocation(sample, "public_hex", 1_000_000);
    expect(res.zone).toBe("Akure / Oja Oba");
    expect(res.raw_anchor_text).toBeUndefined();
    expect(res.delegated_short_url).toBeUndefined();
  });

  it("reveals landmark & proxy only to approved_only viewers", () => {
    const res = discloseListingLocation(sample, "approved_only", 1_000_000);
    expect(res.raw_anchor_text).toBe(sample.raw_anchor_text);
    expect(res.human_proxy_cue).toBe(sample.human_proxy_cue);
    expect(res.delegated_short_url).toBeUndefined();
  });

  it("reveals delegated short link to paid_order_only before expiry", () => {
    const res = discloseListingLocation(sample, "paid_order_only", 1_000_000);
    expect(res.delegated_short_url).toBe(sample.delegated_short_url);
  });

  it("reverts to public_hex after expiry", () => {
    const res = discloseListingLocation(sample, "paid_order_only", 3_000_000);
    expect(res.tier).toBe("public_hex");
    expect(res.expired).toBe(true);
    expect(res.raw_anchor_text).toBeUndefined();
    expect(res.delegated_short_url).toBeUndefined();
  });

  it("formats a clean WhatsApp pickup card", () => {
    const msg = formatPickupWhatsAppCard("Bosch Drill", sample, "paid_order_only", 1_000_000);
    expect(msg).toContain("*Pickup: Bosch Drill*");
    expect(msg).toContain("https://i.intitech.dev/d/loan99");
  });
});
