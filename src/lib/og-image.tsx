import { ImageResponse } from "next/og";
import { appIconArt } from "./app-icon";
import { LANDING_HEADLINE } from "./landing";

/** The link preview (Open Graph and Twitter): the app icon, "ArmoryPal" and the landing headline. */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = `ArmoryPal: ${LANDING_HEADLINE}`;

// Light-theme palette values from globals.css. next/og bundles only a regular-weight font, so no bold.
export function ogImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 96,
          gap: 48,
          background: "#f3f5f6",
          color: "#1a1f24",
          borderBottom: "24px solid #99c41e",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 32 }}>
          {appIconArt(128)}
          <div style={{ fontSize: 64 }}>ArmoryPal</div>
        </div>
        <div style={{ fontSize: 96, lineHeight: 1.05, maxWidth: 1000 }}>{LANDING_HEADLINE}</div>
      </div>
    ),
    OG_SIZE,
  );
}
