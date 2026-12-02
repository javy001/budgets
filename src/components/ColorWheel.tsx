import React from 'react';
import { Input } from '@/components/ui/input';
import { hexToHsv, hsvToHex, isHex, type Hsv } from '@/lib/color';
import { categoryColor } from '@/lib/category';

interface Props {
  value: string; // '#rrggbb'
  onChange: (hex: string) => void;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// Hue around the circle (red at the top, clockwise), saturation from the center
// out, and a brightness slider below. Arrow keys on the wheel: left/right turn
// the hue, up/down change saturation.
export function ColorWheel({ value, onChange }: Props) {
  const wheel = React.useRef<HTMLDivElement>(null);
  // Kept as HSV so hue isn't lost at zero saturation or brightness
  const [hsv, setHsv] = React.useState<Hsv>(() => hexToHsv(value));
  const [hexText, setHexText] = React.useState(value);

  const update = (next: Hsv) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setHexText(hex);
    onChange(hex);
  };

  const pickAt = (e: React.PointerEvent) => {
    const box = wheel.current!.getBoundingClientRect();
    const r = box.width / 2;
    const dx = e.clientX - box.left - r;
    const dy = e.clientY - box.top - r;
    const h = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    update({ ...hsv, h, s: clamp(Math.hypot(dx, dy) / r, 0, 1) });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    const moves: Record<string, Partial<Hsv>> = {
      ArrowLeft: { h: (hsv.h - step + 360) % 360 },
      ArrowRight: { h: (hsv.h + step) % 360 },
      ArrowUp: { s: clamp(hsv.s + step / 100, 0, 1) },
      ArrowDown: { s: clamp(hsv.s - step / 100, 0, 1) },
    };
    if (!moves[e.key]) return;
    e.preventDefault();
    update({ ...hsv, ...moves[e.key] });
  };

  // Thumb position: angle from hue, distance from saturation
  const angle = (hsv.h * Math.PI) / 180;
  const thumbX = 50 + Math.sin(angle) * hsv.s * 50;
  const thumbY = 50 - Math.cos(angle) * hsv.s * 50;

  return (
    <div className="flex items-center gap-5 max-sm:flex-col">
      <div
        ref={wheel}
        role="slider"
        tabIndex={0}
        aria-label="Color wheel"
        aria-valuetext={`Hue ${Math.round(hsv.h)} degrees, saturation ${Math.round(hsv.s * 100)}%`}
        aria-valuenow={Math.round(hsv.h)}
        aria-valuemin={0}
        aria-valuemax={359}
        data-vaul-no-drag
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pickAt(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pickAt(e)}
        className="relative size-44 shrink-0 cursor-crosshair touch-none rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        style={{
          background:
            'radial-gradient(circle closest-side, #fff, transparent), conic-gradient(red, yellow, lime, cyan, blue, magenta, red)',
        }}
      >
        {/* Brightness darkens the whole wheel */}
        <div className="absolute inset-0 rounded-full bg-black" style={{ opacity: 1 - hsv.v }} />
        <div
          className="pointer-events-none absolute size-5 -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4),0_1px_3px_rgb(0_0_0/0.4)]"
          style={{ left: `${thumbX}%`, top: `${thumbY}%`, backgroundColor: value }}
        />
      </div>

      <div className="flex w-full min-w-0 flex-col gap-3">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
          Brightness
          <input
            type="range"
            data-vaul-no-drag
            min={0}
            max={100}
            value={Math.round(hsv.v * 100)}
            onChange={(e) => update({ ...hsv, v: Number(e.target.value) / 100 })}
            className="h-3 w-full cursor-pointer appearance-none rounded-full accent-foreground"
            style={{ background: `linear-gradient(to right, #000, ${hsvToHex({ ...hsv, v: 1 })})` }}
          />
        </label>
        <div className="flex items-center gap-3">
          <span
            className="size-9 shrink-0 rounded-lg border"
            style={{ backgroundColor: categoryColor(value) }}
            aria-hidden
          />
          <Input
            aria-label="Hex color"
            value={hexText}
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            className="font-mono uppercase"
            onChange={(e) => {
              const text = e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`;
              setHexText(text);
              if (isHex(text)) {
                setHsv(hexToHsv(text));
                onChange(text.toLowerCase());
              }
            }}
            onBlur={() => setHexText(value)}
          />
        </div>
      </div>
    </div>
  );
}
