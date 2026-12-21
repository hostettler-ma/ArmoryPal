import { OG_ALT, OG_SIZE, ogImage } from "@/lib/og-image";

// The same picture as opengraph-image.tsx, also public via the middleware matcher.
export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function TwitterImage() {
  return ogImage();
}
