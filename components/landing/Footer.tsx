import styles from "./tokens.module.css";

export function Footer() {
  return (
    <footer className="px-6 pb-10 sm:px-10 lg:px-20">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-6">
        <div
          className="w-full border-t"
          style={{ borderColor: "var(--matra-border-default)" }}
        />
        <p
          className={`${styles.footerLabel} w-full text-center`}
          style={{ color: "var(--matra-text-secondary)" }}
        >
          Copyright 2026
        </p>
      </div>
    </footer>
  );
}
