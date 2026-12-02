import React from 'react';
import { formatAmountTyping } from '@/lib/money';

// Wires an amount input so it shows commas as you type ("1,234.50"), keeping
// the cursor after the same digit. Spread the result onto the <input>.
export function useAmountField(value: string, onChange: (text: string) => void) {
  const ref = React.useRef<HTMLInputElement>(null);
  const caret = React.useRef<number | null>(null);

  // After React writes the reformatted value, put the cursor back
  React.useLayoutEffect(() => {
    const input = ref.current;
    if (caret.current === null || !input || document.activeElement !== input) return;
    input.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  return {
    ref,
    value,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const { text, caret: next } = formatAmountTyping(e.target.value, e.target.selectionStart ?? undefined);
      caret.current = next;
      onChange(text);
    },
  };
}
