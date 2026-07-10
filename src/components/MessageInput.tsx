import { FormEvent, useState } from "react";
import type { UiLanguage } from "../i18n/ui";
import { getUiCopy } from "../i18n/ui";

interface MessageInputProps {
  disabled?: boolean;
  language: UiLanguage;
  onSubmit: (value: string) => Promise<void>;
  onReset: () => void;
}

export function MessageInput({
  disabled,
  language,
  onSubmit,
  onReset,
}: MessageInputProps) {
  const [value, setValue] = useState("");
  const copy = getUiCopy(language);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const current = value;
    setValue("");
    await onSubmit(current);
  }

  return (
    <form className="input-form" onSubmit={handleSubmit}>
      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={copy.inputPlaceholder}
        disabled={disabled}
      />
      <div className="toolbar">
        <div className="button-row">
          <button className="button" type="submit" disabled={disabled || !value.trim()}>
            {copy.send}
          </button>
          <button
            className="button button-secondary"
            type="button"
            onClick={onReset}
            disabled={disabled}
          >
            {copy.reset}
          </button>
        </div>
      </div>
    </form>
  );
}
