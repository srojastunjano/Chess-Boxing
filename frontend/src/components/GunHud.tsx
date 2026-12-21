import { useEffect, useRef } from "react";
import { PLAYER_MAX_HP, WEAPONS } from "@chess-boxing/types/weapons";
import type { TeamId } from "@chess-boxing/types/palette";
import type { PlayerGunState } from "../game/arena";
import { Panel } from "./ui/Panel";
import { WeaponIcon } from "./hud/WeaponIcon";
import { hpBand, isLowAmmo, pipCount } from "./hud/helpers";
import "./hud/hud.css";

const finite = (n: number | null): n is number => n !== null && Number.isFinite(n);

export interface GunHudProps {
  me: PlayerGunState;
  /** Team accent for the weapon icon. */
  team?: TeamId;
  /** Drops the overlay to 55% opacity while action is under it. */
  faded?: boolean;
  /** Lays out in normal flow instead of floating bottom-right (dev galleries). */
  inline?: boolean;
}

/** Bottom-right gun-phase overlay: weapon icon and name, HP bar, ammo pips or number, reload bar. */
export function GunHud({ me, team = "p1", faded = false, inline = false }: GunHudProps) {
  const weapon = WEAPONS[me.weaponTier] ?? WEAPONS[0]!;
  const hp = Math.max(0, Math.min(PLAYER_MAX_HP, me.hp));
  const band = hpBand(hp);
  const pct = (hp / PLAYER_MAX_HP) * 100;
  // The fill snaps down on a hit (the ghost bar lags behind it) but refills smoothly, e.g. on respawn.
  const lastHp = useRef(hp);
  const rising = hp > lastHp.current;
  useEffect(() => {
    lastHp.current = hp;
  }, [hp]);

  const ammo = finite(me.ammo) ? me.ammo : null;
  const pips = pipCount(weapon.magazine);
  const low = ammo !== null && isLowAmmo(ammo, weapon.magazine);

  return (
    <Panel variant="parchment" className={`gun-hud${faded ? " gun-hud--faded" : ""}${inline ? " gun-hud--inline" : ""}`}>
      <div className="gun-icon" title={weapon.name}>
        <WeaponIcon index={me.weaponTier} team={team} />
      </div>
      <div className="gun-body">
        <div className="gun-name" title={weapon.name}>{weapon.name}</div>
        <div className={`gun-hp gun-hp--${band}`}>
          <span aria-hidden="true">♥</span>
          <div
            className="gun-hp-bar"
            role="meter"
            aria-label="HP"
            aria-valuemin={0}
            aria-valuemax={PLAYER_MAX_HP}
            aria-valuenow={Math.ceil(hp)}
          >
            <div className="gun-hp-ghost" style={{ width: `${pct}%` }} />
            <div className="gun-hp-fill" style={{ width: `${pct}%`, transition: rising ? "width 500ms ease-out" : "none" }} />
          </div>
          <span className="gun-hp-num">
            {Math.ceil(hp)}
            {band === "low" ? "!" : ""}
          </span>
        </div>
        <div className={`gun-ammo${low ? " gun-ammo--low" : ""}`}>
          {!me.alive ? (
            <span>Respawning…</span>
          ) : me.reloading ? (
            <>
              <div className="gun-reload">
                <i style={{ animationDuration: `${weapon.reloadMs}ms` }} />
              </div>
              RELOAD
            </>
          ) : ammo === null ? (
            <b aria-label="Unlimited ammo">∞</b>
          ) : pips !== null ? (
            <>
              <span className="gun-pips" role="img" aria-label={`Ammo ${ammo} of ${weapon.magazine}`}>
                {Array.from({ length: pips }, (_, i) => (
                  <span key={i} className={`gun-pip${i < ammo ? "" : " gun-pip--empty"}`} />
                ))}
              </span>
              {low && <span className="gun-low">!</span>}
            </>
          ) : (
            <>
              <b>{ammo}</b>/ {weapon.magazine}
              {low && <span className="gun-low">!</span>}
            </>
          )}
        </div>
      </div>
    </Panel>
  );
}
