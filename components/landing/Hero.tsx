import { assetPath } from "./assetPath";
import styles from "./tokens.module.css";

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden px-6 pt-10 pb-14 sm:px-10 sm:pt-12 lg:px-20 lg:pt-10 lg:pb-16">
      {/* Decorative background: Figma's blurred colour wash + Tamil/Kannada/
          Devanagari letterform watermarks. Purely ambient — no content, so
          it's hidden from assistive tech, not given alt text. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={assetPath("/illustrations/matra-hero-background.svg")}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[480px] w-full select-none object-cover object-top sm:h-[560px] lg:h-[640px]"
      />

      <div className="relative z-10 mx-auto flex max-w-[1280px] flex-col items-start gap-10 lg:flex-row lg:items-center lg:gap-20">
        <div className="flex w-full flex-col items-start gap-8 lg:flex-1">
          <div className="flex flex-col gap-2">
            <p
              className={styles.eyebrow}
              style={{ color: "var(--matra-text-secondary)" }}
            >
              WELCOME TO MATRA
            </p>
            <h1
              className={styles.displayHeadline}
              style={{ color: "var(--matra-text-primary)" }}
            >
              Find broken Indic-language screens before your users do
            </h1>
          </div>

          <div className="flex w-full flex-col gap-4 sm:w-auto sm:flex-row">
            {/* TODO: /api/demo/start does not exist yet (owned by the
                Stripe-loop session). Once it does, POST to it and redirect
                to /w/{id}/quote instead of this static link. */}
            <a
              href="/demo"
              className={`${styles.buttonLabel} inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-lg px-8 text-center transition-opacity hover:opacity-90 sm:w-auto`}
              style={{
                background: "var(--matra-accent)",
                color: "var(--matra-text-white)",
              }}
            >
              Try with the Pocketwise sample
            </a>
            <a
              href="#how-it-works"
              className={`${styles.buttonLabel} inline-flex h-12 w-full items-center justify-center whitespace-nowrap rounded-lg px-8 text-center transition-opacity hover:opacity-80 sm:w-auto`}
              style={{
                background: "var(--matra-bg-subtle)",
                color: "var(--matra-text-primary)",
              }}
            >
              Know more
            </a>
          </div>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={assetPath("/illustrations/matra-hero-landing.svg")}
          alt="Two phone screens side by side: an English money app and its Hindi translation, with a magnifying glass circling a mistranslated word for review"
          className="w-full max-w-[600px] lg:w-[600px] lg:flex-shrink-0"
        />
      </div>
    </section>
  );
}
