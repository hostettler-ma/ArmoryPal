import { OG_ALT, OG_SIZE, ogImage } from "@/lib/og-image";

// Public: skipped by the middleware matcher, so Discord and others can fetch it signed out.
export const alt = OG_ALT;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function OpenGraphImage() {
  return ogImage();
}
