import "./screens.css";

export const ROOM_CODE_LENGTH = 6;

/** Six code cells; empty cells show a dash, `active` gets the focus ring when the cells' input is focused. */
export function RoomCode({ chars, active, label }: { chars: string; active?: number; label?: string }) {
  return (
    <div className="room-code" role={label ? "group" : undefined} aria-label={label}>
      {Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => (
        <span key={i} className={i === active ? "room-code-cell room-code-cell--active" : "room-code-cell"}>
          {chars[i]}
        </span>
      ))}
    </div>
  );
}
