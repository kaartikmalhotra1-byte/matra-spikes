const GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?" +
  [
    "family=Anek+Latin:wdth,wght@75..125,100..800",
    "family=Anek+Devanagari:wdth,wght@80..125,100..800",
    "family=Anek+Bangla:wdth,wght@80..125,100..800",
    "family=Anek+Tamil:wdth,wght@80..125,100..800",
  ].join("&") +
  "&display=swap";

/**
 * Loads the four Anek variable fonts (wdth + wght axes) for the landing
 * page only. No global font setup exists yet, so this renders its own
 * <link> tags — Next.js hoists them into <head> without touching
 * app/layout.tsx.
 */
export function LandingFonts() {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link
        rel="preconnect"
        href="https://fonts.gstatic.com"
        crossOrigin="anonymous"
      />
      <link rel="stylesheet" href={GOOGLE_FONTS_HREF} />
    </>
  );
}
