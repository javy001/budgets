import React from 'react';
import { centsToInput, formatAmountTyping, parseDollarsToCents } from '@/lib/money';

// Wires an amount input cash-register style: the decimal point is always there
// and digits fill in from the right ("1000" shows "10.00"), with commas, keeping
// the cursor before the same digits. Pasting a written amount ("12.50", "$1,200")
// takes it as dollars. Spread the result onto the <input>.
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
    inputMode: 'numeric' as const,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = formatAmountTyping(e.target.value, e.target.selectionStart ?? undefined);
      if (!next) return; // too large: keep what was there
      caret.current = next.caret;
      onChange(next.text);
    },
    onPaste: (e: React.ClipboardEvent<HTMLInputElement>) => {
      const cents = parseDollarsToCents(e.clipboardData.getData('text'));
      if (cents === null) return;
      e.preventDefault();
      const text = cents === 0 ? '' : centsToInput(cents);
      caret.current = text.length;
      onChange(text);
    },
  };
}
