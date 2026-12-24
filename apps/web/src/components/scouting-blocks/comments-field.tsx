/** Free-text notes for what the numbers miss. */
export function CommentsField({
  value,
  onChange,
  disabled,
  placeholder = "What won't the numbers show?",
  id = "sc-comments",
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  id?: string;
}) {
  return (
    <div className="sc-section" id={id}>
      <h2 className="sc-section-title">
        <label htmlFor="match-comments">Comments</label>
      </h2>
      <textarea
        id="match-comments"
        aria-label="Comments"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}
