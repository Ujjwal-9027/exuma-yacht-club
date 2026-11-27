function safeTrackingUrl(value: string | null | undefined): string | null {
  const url = value?.trim();
  if (!url) return null;

  try {
    const parsedUrl = new URL(url);
    return ["http:", "https:"].includes(parsedUrl.protocol) ? url : null;
  } catch {
    return null;
  }
}

export function getCarrierTrackingUrl(
  carrier: string | null | undefined,
  trackingNumber: string | null | undefined,
  trackingUrl?: string | null,
): string | null {
  const providedUrl = safeTrackingUrl(trackingUrl);
  if (providedUrl) return providedUrl;

  const normalizedCarrier = carrier?.trim().toLowerCase() ?? "";
  const number = trackingNumber?.trim();
  if (!number) return null;

  const encodedNumber = encodeURIComponent(number);
  if (normalizedCarrier.startsWith("usps")) {
    return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodedNumber}`;
  }
  if (normalizedCarrier.startsWith("ups")) {
    return `https://www.ups.com/track?tracknum=${encodedNumber}`;
  }
  if (normalizedCarrier.startsWith("fedex")) {
    return `https://www.fedex.com/fedextrack/?trknbr=${encodedNumber}`;
  }
  if (normalizedCarrier.startsWith("dhl")) {
    return `https://www.dhl.com/us-en/home/tracking.html?tracking-id=${encodedNumber}`;
  }
  return null;
}
