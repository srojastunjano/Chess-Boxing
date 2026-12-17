import { PALETTE } from "@chess-boxing/types/palette";
import { PLAYER_MAX_HP, WEAPONS } from "@chess-boxing/types/weapons";
import type { PlayerGunState } from "../game/arena";
import { blightHud } from "../game/blight";
import { baseShieldSeconds, PIECE_GLYPH } from "../game/draw";

const finite = (n: number | null): n is number => n !== null && Number.isFinite(n);

/** Piece, weapon, tier, HP, ammo, reload status and kills for the local player. */
export function GunHud({ me, blightRadius }: { me: PlayerGunState; blightRadius: number | null }) {
  const weapon = WEAPONS[me.weaponTier] ?? WEAPONS[0]!;
  const ammo = finite(me.ammo) ? me.ammo : "∞";
  const magazine = finite(weapon.magazine) ? weapon.magazine : "∞";
  const shield = baseShieldSeconds(me.protectionMs);
  const blight = blightHud(blightRadius, me.position, me.alive);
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
      {blight.status && <span style={{ color: PALETTE.blight.emberRed }}>{blight.status}</span>}
      {blight.warning && (
        <strong style={{ background: PALETTE.blight.emberRed, color: "#fff", padding: "0 8px", borderRadius: 3 }}>
          {blight.warning}
        </strong>
      )}
      <span>Kills {me.killCount}</span>
      {!me.alive && <strong>Respawning…</strong>}
    </div>
  );
}
