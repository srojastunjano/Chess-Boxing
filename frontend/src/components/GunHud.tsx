import { PLAYER_MAX_HP, WEAPONS } from "@chess-boxing/types/weapons";
import type { PlayerGunState } from "../game/arena";
import { baseShieldSeconds, PIECE_GLYPH } from "../game/draw";

const finite = (n: number | null): n is number => n !== null && Number.isFinite(n);

/** Piece, weapon, tier, HP, ammo, reload status and kills for the local player. */
export function GunHud({ me }: { me: PlayerGunState }) {
  const weapon = WEAPONS[me.weaponTier] ?? WEAPONS[0]!;
  const ammo = finite(me.ammo) ? me.ammo : "∞";
  const magazine = finite(weapon.magazine) ? weapon.magazine : "∞";
  const shield = baseShieldSeconds(me.protectionMs);
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        gap: 24,
        padding: "4px 8px",
        font: "14px monospace",
        whiteSpace: "nowrap",
        minHeight: 24,
      }}
    >
      <span>
        {PIECE_GLYPH[weapon.piece]} {weapon.name} (Tier {me.weaponTier + 1}/{WEAPONS.length})
      </span>
      <span>
        HP {Math.max(0, Math.ceil(me.hp))}/{PLAYER_MAX_HP}
      </span>
      <span>
        Ammo {ammo}/{magazine}
      </span>
      {me.reloading && <strong>Reloading…</strong>}
      {shield !== null && <span>Base shield {shield}s</span>}
      <span>Kills {me.killCount}</span>
      {!me.alive && <strong>Respawning…</strong>}
    </div>
  );
}
