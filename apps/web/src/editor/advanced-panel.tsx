import { Button, TextArea } from "@configurator/ui";

export function AdvancedPanel({
  value,
  issues,
  readOnly,
  onChange,
  onApply,
  onDiscard,
}: {
  value: string;
  issues: string | null;
  readOnly: boolean;
  onChange: (value: string) => void;
  onApply: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-4">
      <p className="studio-note">The document is applied only when it passes validation. Formulas stay declarative. JavaScript is not executed.</p>
      <TextArea className="min-h-0 flex-1" value={value} readOnly={readOnly} spellCheck={false} onChange={(event) => onChange(event.target.value)} />
      {issues ? <p className="studio-error">{issues}</p> : null}
      <div className="flex gap-2">
        <Button variant="primary" disabled={readOnly} onClick={onApply}>
          Apply JSON
        </Button>
        <Button disabled={readOnly} onClick={onDiscard}>
          Discard
        </Button>
      </div>
    </div>
  );
}
