import React from "react";
import { Input } from "../ui";
import type { Palette } from "../../core/types";

/** Free-text notes for what the numbers miss. */
export function CommentsField({
  value,
  onChange,
  onFocus,
  theme,
  placeholder = "Anything the numbers won't show",
}: {
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  theme: Palette;
  placeholder?: string;
}) {
  return (
    <Input
      label="Comments"
      theme={theme}
      onFocus={onFocus}
      multiline
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
    />
  );
}
