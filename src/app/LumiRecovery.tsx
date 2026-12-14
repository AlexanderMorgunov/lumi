export function LumiRecovery({
  hint,
  disabled,
  onHint,
  onRule,
  onClose,
}: {
  hint: string | null;
  disabled: boolean;
  onHint: () => void;
  onRule: () => void;
  onClose: () => void;
}) {
  return (
    <aside
      className="recovery-card"
      aria-label="Помощь Люми"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !disabled) {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div
        className="recovery-copy"
        role="status"
        tabIndex={hint ? 0 : undefined}
      >
        {hint ?? (
          <>
            <strong>Люми</strong> Я устал.
            <span className="recovery-invite"> Давай с подсказкой?</span>
          </>
        )}
      </div>
      <div className="recovery-actions">
        {!hint && (
          <button className="primary" disabled={disabled} onClick={onHint}>
            Подсказка
          </button>
        )}
        <button
          disabled={disabled}
          onClick={onRule}
          aria-label="Повторить правило"
          aria-haspopup="dialog"
        >
          <span className="recovery-invite">Повторить </span>правило
        </button>
      </div>
      <button
        type="button"
        className="recovery-close"
        disabled={disabled}
        aria-label="Закрыть помощь Люми"
        onClick={onClose}
      >
        ×
      </button>
    </aside>
  );
}
