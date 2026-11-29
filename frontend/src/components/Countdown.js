"use client";

function pad(n) {
  return String(n).padStart(2, "0");
}

// Renders a deadline relative to `now`. `now` is passed in by the parent
// (one shared 1-second ticker) instead of each card running its own timer.
export default function Countdown({ endsAt, now }) {
  const left = endsAt - now;
  if (left <= 0) return <span className="font-medium text-neutral-300">Bidding closed</span>;

  const s = Math.floor(left / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const urgent = left < 60 * 60 * 1000;

  return (
    <span className={`font-mono font-semibold tabular-nums ${urgent ? "text-rust-400" : "text-olive-400"}`}>
      {d > 0 && `${d}d `}{pad(h)}:{pad(m)}:{pad(sec)}
    </span>
  );
}
