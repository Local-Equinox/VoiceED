import styles from './Pagination.module.css';

export function ArrowButton({ direction, label, disabled, onClick }) {
  return (
    <button
      type="button"
      className={`btn btn--secondary ${styles.arrowButton}`}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <svg
        className={direction === 'previous' ? styles.previous : undefined}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 12h15m-6-6 6 6-6 6" />
      </svg>
    </button>
  );
}

export function Pagination({
  label,
  children,
  previousDisabled,
  nextDisabled,
  onPrevious,
  onNext,
}) {
  return (
    <nav className={styles.pagination} aria-label={label}>
      <ArrowButton
        direction="previous"
        label="Previous page"
        disabled={previousDisabled}
        onClick={onPrevious}
      />
      <span role="status">{children}</span>
      <ArrowButton
        direction="next"
        label="Next page"
        disabled={nextDisabled}
        onClick={onNext}
      />
    </nav>
  );
}
