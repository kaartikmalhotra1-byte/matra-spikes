import { assetPath } from "./assetPath";
import styles from "./tokens.module.css";

const STEPS: Array<{
  icon: string;
  alt: string;
  lead: string;
  rest: string;
}> = [
  {
    icon: "/illustrations/matra-step-1.svg",
    alt: "A fan of app screenshots in several languages, with an upload arrow",
    lead: "Upload your screens",
    rest: "every screen, in every language you ship",
  },
  {
    icon: "/illustrations/matra-step-2.svg",
    alt: "A receipt-style quote listing languages and a price range",
    lead: "Approve the quote",
    rest: "know the cost and set a cap before anything runs",
  },
  {
    icon: "/illustrations/matra-step-3.svg",
    alt: "A phone screen with a translated string circled by a magnifying glass",
    lead: "Matra checks each screen",
    rest: "rules for what can be checked exactly, AI for what must be seen",
  },
  {
    icon: "/illustrations/matra-step-4.svg",
    alt: "A fixed screen with a checkmark badge, next to a billing summary",
    lead: "Fix with proof, pay per check",
    rest: "evidence you can act on without reading the language, billed only for completed checks",
  },
];

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="px-6 pt-10 pb-16 sm:px-10 lg:px-20 lg:pt-14 lg:pb-24"
    >
      <div className="mx-auto flex max-w-[1280px] flex-col gap-8 lg:gap-14">
        <div
          className="w-full border-t"
          style={{ borderColor: "var(--matra-border-default)" }}
        />

        <div className="flex flex-col gap-2">
          <h2
            className={styles.displayHeadline}
            style={{ color: "var(--matra-text-primary)" }}
          >
            How it works?
          </h2>
          <p
            className={styles.subheading}
            style={{ color: "var(--matra-text-secondary)" }}
          >
            Matra ensure translations match use-case, no script is clipped
            due to different line heights &amp; more.
          </p>
        </div>

        {/* Figma (node 16:11829) lays these out as a flat flex row —
            4 fixed 240x240 icon columns and 3 small arrow connectors,
            space-distributed with justify-between — rather than 4 equal
            stretched columns. Mirrored here with the arrows as their own
            (decorative) list items between the step items. */}
        <ol className="grid grid-cols-1 gap-y-12 sm:grid-cols-2 lg:flex lg:flex-row lg:items-center lg:justify-between lg:gap-0">
          {STEPS.flatMap((step, i) => [
            <li
              key={step.lead}
              className="flex flex-col items-center gap-4 text-center lg:w-[240px] lg:shrink-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={assetPath(step.icon)}
                alt={step.alt}
                className="h-24 w-24 shrink-0 sm:h-32 sm:w-32 lg:h-[240px] lg:w-[240px]"
              />
              <p
                className={styles.stepCaption}
                style={{ color: "var(--matra-text-secondary)" }}
              >
                <strong
                  className="font-semibold"
                  style={{ color: "var(--matra-text-primary)" }}
                >
                  {step.lead}:
                </strong>{" "}
                {step.rest}
              </p>
            </li>,
            i < STEPS.length - 1 ? (
              <li
                key={`${step.lead}-arrow`}
                className="hidden shrink-0 items-center justify-center lg:flex lg:w-[47px]"
                aria-hidden="true"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={assetPath("/illustrations/matra-step-arrow.svg")}
                  alt=""
                  className="h-3 w-full"
                />
              </li>
            ) : null,
          ])}
        </ol>
      </div>
    </section>
  );
}
