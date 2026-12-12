import { assetPath } from "../landing/assetPath";
import styles from "../landing/tokens.module.css";

/**
 * Nav for the demo flow (Figma node 8:10786). Same wordmark as the landing
 * nav, but the right side shows the signed-in user instead of nothing —
 * there's no auth yet, so this is a static placeholder, not a real session.
 */
export function DemoNav() {
  return (
    <header
      className="flex w-full items-center justify-between border-b px-6 py-6 sm:px-10 lg:px-20"
      style={{ borderColor: "var(--matra-border-default)" }}
    >
      <span
        className={styles.wordmark}
        style={{
          color: "var(--matra-text-primary)",
          fontFamily: "var(--matra-font-latin)",
        }}
      >
        matra
      </span>

      {/* TODO: static placeholder until auth exists — not a real session. */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={assetPath("/illustrations/matra-icon-user.svg")}
            alt=""
            aria-hidden="true"
            className="h-6 w-6"
          />
          <span
            className={styles.buttonLabel}
            style={{ color: "var(--matra-text-primary)" }}
          >
            Kaartik Malhotra (Test)
          </span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={assetPath("/illustrations/matra-icon-chevron.svg")}
          alt=""
          aria-hidden="true"
          className="h-6 w-6"
        />
      </div>
    </header>
  );
}
