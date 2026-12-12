import { assetPath } from "../landing/assetPath";
import styles from "../landing/tokens.module.css";

const CHECKLIST = [
  "Translations really match the use case",
  "No script is clipped due to variable line heights",
  "Something else",
];

/**
 * Add your product screens — Figma node 8:10786. Reached from the landing
 * page's "Try with the Pocketwise sample" CTA (Hero.tsx links to /demo).
 *
 * None of the three actions are wired up: the sample-run and upload
 * pipelines live in app/api + lib, owned by the billing/check-pipeline
 * session, and aren't built yet. These are <button>s (not links) so they
 * don't look like navigation that silently does nothing.
 */
export function AddScreens() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-10 px-6 py-16 sm:px-10 lg:px-20">
      <div className="flex flex-col items-center gap-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={assetPath("/illustrations/matra-upload-screens.svg")}
          alt="A smartphone being lifted out of an open shipping box by a hand"
          className="h-[200px] w-[254px] sm:h-[240px] sm:w-[305px]"
        />

        <div className="flex flex-col items-center gap-2 text-center">
          <h1
            className={styles.pageHeading}
            style={{ color: "var(--matra-text-primary)" }}
          >
            Add your product screens
          </h1>
          <p
            className={styles.pageSubheading}
            style={{ color: "var(--matra-text-secondary)" }}
          >
            Upload or share the figma link of your digital product and ensure
          </p>
        </div>

        <ul className="flex flex-col items-center gap-3">
          {CHECKLIST.map((item) => (
            <li key={item} className="flex items-start gap-2 sm:items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={assetPath("/illustrations/matra-icon-check.svg")}
                alt=""
                aria-hidden="true"
                className="h-6 w-6 shrink-0"
              />
              <span
                className={styles.stepCaption}
                style={{ color: "var(--matra-text-secondary)" }}
              >
                {item}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/*
       * Figma (node 18:12090) puts the button column at a fixed x
       * regardless of row content, with annotations in their own column
       * further right — not each row centered as its own unit. A grid
       * with a fixed first column reproduces that; independently
       * flex-centering each row (the earlier approach) let a row's
       * annotation length push its button left/right out of line with
       * the others.
       */}
      <div className="grid grid-cols-1 items-center justify-items-center gap-x-3 gap-y-2 sm:grid-cols-[400px_auto] sm:justify-items-stretch">
        {/* TODO: should POST to /api/demo/start (not built yet) and load
            the Pocketwise sample screens into the check queue. */}
        <button
          type="button"
          className={`${styles.buttonLabel} ${styles.btnPrimary} h-12 w-full max-w-[400px] rounded-lg px-8 sm:max-w-none`}
        >
          Try it with sample screens
        </button>
        <span
          className={`${styles.stepCaption} hidden items-center gap-2 whitespace-nowrap sm:flex`}
          style={{ color: "var(--matra-text-secondary)" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={assetPath("/illustrations/matra-icon-arrow-left.svg")}
            alt=""
            aria-hidden="true"
            className="h-6 w-6"
          />
          Happy flow
        </span>

        {/* TODO: should open a real upload flow (owned by the
            billing/check-pipeline session) once it exists. */}
        <button
          type="button"
          className={`${styles.buttonLabel} ${styles.btnSecondary} h-12 w-full max-w-[400px] rounded-lg px-8 sm:max-w-none`}
        >
          Upload your own screens
        </button>
        <span
          className={`${styles.stepCaption} hidden items-center gap-2 whitespace-nowrap sm:flex`}
          style={{ color: "var(--matra-text-secondary)" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={assetPath("/illustrations/matra-icon-arrow-left.svg")}
            alt=""
            aria-hidden="true"
            className="h-6 w-6"
          />
          Works real-time (Try it out)
        </span>

        {/* TODO: should open a dialog to paste a Figma link, once that
            flow exists. */}
        <button
          type="button"
          className={`${styles.buttonLabel} ${styles.btnTertiary} h-12 w-full max-w-[400px] rounded-lg px-8 sm:max-w-none`}
        >
          Share figma link
        </button>
      </div>
    </main>
  );
}
