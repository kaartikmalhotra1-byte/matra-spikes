import styles from "./tokens.module.css";

export function TestModeBanner() {
  return (
    <div
      className="w-full border-b px-6 py-3 text-center sm:px-10 lg:px-20"
      style={{
        borderColor: "var(--matra-border-default)",
        background: "var(--matra-accent-subtle)",
      }}
    >
      <p className={styles.bannerText} style={{ color: "var(--matra-text-primary)" }}>
        Test mode. Use card 4242 4242 4242 4242, any future date, any CVC. No
        real money moves.
      </p>
    </div>
  );
}
