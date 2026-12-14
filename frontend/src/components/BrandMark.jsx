function BrandMark({ variant = "blue" }) {
  return (
    <span className={`brand-mark brand-mark--${variant}`} aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none">
        <circle cx="16" cy="16" r="8.5" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="16" cy="16" r="2.5" fill="currentColor" />
        <path
          d="M16 3.5v3M16 25.5v3M3.5 16h3m19 0h3M7.16 7.16l2.12 2.12m13.44 13.44 2.12 2.12m0-17.68-2.12 2.12M9.28 22.72l-2.12 2.12"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.7"
        />
      </svg>
    </span>
  );
}

export default BrandMark;
