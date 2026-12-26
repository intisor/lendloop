/**
 * Trust-gated progressive disclosure helper for LendLoop pickup locations.
 * Aligned with `@intitech/place-pulse` (`place_pulse.v1`).
 *
 * - Public board (`public_hex`): coarse zone / cell ID only (home safety!)
 * - Approved borrower (`approved_only`): landmark cue + human proxy + approach note
 * - Active handover (`paid_order_only`): exact expiring short URL / pin reference
 */

export type GeoTrustTier = "public_hex" | "approved_only" | "paid_order_only" | "internal_audit";

const TIER_RANK: Record<GeoTrustTier, number> = {
  public_hex: 0,
  approved_only: 1,
  paid_order_only: 2,
  internal_audit: 3,
};

export interface ListingGeoLocation {
  cell_res7: string;
  cell_res9: string;
  zone: string;
  raw_anchor_text?: string;
  human_proxy_cue?: string;
  approach_note?: string;
  delegated_short_url?: string;
  friction_tags?: string[];
  expires_at_utc_ms?: number;
}

export interface DisclosedLocation {
  cell_res7: string;
  cell_res9: string;
  zone: string;
  tier: GeoTrustTier;
  friction_tags: string[];
  raw_anchor_text?: string;
  human_proxy_cue?: string;
  approach_note?: string;
  delegated_short_url?: string;
  expired?: boolean;
}

export function discloseListingLocation(
  location: ListingGeoLocation,
  viewerTier: GeoTrustTier,
  nowUtcMs: number = Date.now(),
): DisclosedLocation {
  const isExpired =
    typeof location.expires_at_utc_ms === "number" && nowUtcMs > location.expires_at_utc_ms;
  const effectiveTier: GeoTrustTier = isExpired ? "public_hex" : viewerTier;
  const rank = TIER_RANK[effectiveTier];

  const out: DisclosedLocation = {
    cell_res7: location.cell_res7,
    cell_res9: location.cell_res9,
    zone: location.zone,
    tier: effectiveTier,
    friction_tags: location.friction_tags ?? [],
  };

  if (isExpired) {
    out.expired = true;
  }

  if (rank >= TIER_RANK.approved_only) {
    if (location.raw_anchor_text) out.raw_anchor_text = location.raw_anchor_text;
    if (location.human_proxy_cue) out.human_proxy_cue = location.human_proxy_cue;
    if (location.approach_note) out.approach_note = location.approach_note;
  }

  if (rank >= TIER_RANK.paid_order_only && location.delegated_short_url) {
    out.delegated_short_url = location.delegated_short_url;
  }

  return out;
}

export function formatPickupWhatsAppCard(
  itemTitle: string,
  location: ListingGeoLocation,
  viewerTier: GeoTrustTier,
  nowUtcMs: number = Date.now(),
): string {
  const d = discloseListingLocation(location, viewerTier, nowUtcMs);
  const lines = [`*Pickup: ${itemTitle.trim()}*`, `Area: ${d.zone}`];
  if (d.raw_anchor_text) lines.push(`Landmark: ${d.raw_anchor_text}`);
  if (d.human_proxy_cue) lines.push(`Ask for: ${d.human_proxy_cue}`);
  if (d.approach_note) lines.push(`Tip: ${d.approach_note}`);
  if (d.friction_tags.length > 0) {
    lines.push(`Heads up: ${d.friction_tags.map((t) => t.replace(/_/g, " ")).join(", ")}`);
  }
  if (d.delegated_short_url) lines.push(`Pin/Photos: ${d.delegated_short_url}`);
  return lines.join("\n");
}
