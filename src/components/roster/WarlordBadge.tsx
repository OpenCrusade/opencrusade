/** Marks a force's Warlord. A small tag, so it sits beside a name without crowding it. */
export function WarlordBadge() {
  return (
    <span
      className="inline-flex flex-none items-center h-[18px] px-1.5 rounded-[4px] bg-plate text-plate-ink font-semibold text-[10px] leading-none tracking-wide"
      data-testid="warlord-badge"
    >
      Warlord
    </span>
  );
}
