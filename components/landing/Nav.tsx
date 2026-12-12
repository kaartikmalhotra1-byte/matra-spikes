import styles from "./tokens.module.css";

export function Nav() {
  return (
    <header
      className="flex w-full items-center border-b px-6 py-6 sm:px-10 sm:py-8 lg:px-20"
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
    </header>
  );
}
