import { useCallback, useEffect, useRef, useState } from "react";
import type { GunMovePayload, Message } from "../../../types/index";
import { P1_SPAWN, P2_SPAWN, type Rect, type Vec2 } from "../game/arena";
import {
  INPUT_HZ,
  MAX_SPEED,
  NO_KEYS,
  aimVector,
  clientToArena,
  directionFromKeys,
  stepPosition,
  toKey,
  type KeysPressed,
} from "../game/input";
import { viewDirToWorld, viewToWorld } from "../game/view";

export interface GunInputSocket {
  send: (message: Message) => boolean;
}

export interface UseGunInputOptions {
  socket: GunInputSocket;
  playerColor: "p1" | "p2";
  arena: { width: number; height: number };
  /** Cover that currently blocks movement (broken cover excluded); read on every prediction step. */
  getCovers?: () => readonly Rect[];
}

export interface UseGunInput {
  state: { keysPressed: KeysPressed };
  /** Pass a mouse event from the arena element; updates aim and crosshair. */
  onMouseMove: (e: { clientX: number; clientY: number; currentTarget: Element }) => void;
  /** Fire at the current aim. */
  onShoot: () => void;
  /** Set the crosshair (world coordinates) directly. */
  updateCrosshair: (pos: Vec2) => void;
  /** Crosshair in world coordinates; convert with worldToView to draw it. */
  crosshair: Vec2;
  /** Locally predicted position; read each frame. */
  positionRef: { readonly current: Vec2 };
  /** Overwrite predicted position with the authoritative one (reconciliation). */
  reconcile: (pos: Vec2) => void;
}

const TICK_MS = 1000 / INPUT_HZ;

export function useGunInput({ socket, playerColor, arena, getCovers }: UseGunInputOptions): UseGunInput {
  const [keysPressed, setKeys] = useState<KeysPressed>(NO_KEYS);
  const [crosshair, setCrosshair] = useState<Vec2>({ x: arena.width / 2, y: arena.height / 2 });
  const keysRef = useRef<KeysPressed>(NO_KEYS);
  const crosshairRef = useRef<Vec2>(crosshair);
  const positionRef = useRef<Vec2>({ ...(playerColor === "p1" ? P1_SPAWN : P2_SPAWN) });
  const sendRef = useRef(socket.send);
  sendRef.current = socket.send;
  const playerColorRef = useRef(playerColor);
  playerColorRef.current = playerColor;
  const getCoversRef = useRef(getCovers);
  getCoversRef.current = getCovers;

  useEffect(() => {
    const setKey = (e: KeyboardEvent, down: boolean) => {
      const key = toKey(e.key);
      if (!key || keysRef.current[key] === down) return;
      keysRef.current = { ...keysRef.current, [key]: down };
      setKeys(keysRef.current);
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "r" && !e.repeat) sendRef.current({ type: "reload", payload: {} });
      setKey(e, true);
    };
    const onUp = (e: KeyboardEvent) => setKey(e, false);
    const onBlur = () => {
      keysRef.current = NO_KEYS;
      setKeys(NO_KEYS);
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // Fixed-rate loop: predict locally every tick, send a move while moving and one stop on release.
  useEffect(() => {
    let last = performance.now();
    let wasMoving = false;
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      // Keys are screen-space (W = up); prediction and the server work in world space.
      const dir = viewDirToWorld(directionFromKeys(keysRef.current), playerColorRef.current);
      const moving = dir.x !== 0 || dir.y !== 0;
      if (moving) positionRef.current = stepPosition(positionRef.current, dir, MAX_SPEED, dt, getCoversRef.current?.());
      if (moving || wasMoving) {
        const payload: GunMovePayload = {
          direction: dir,
          speed: moving ? MAX_SPEED : 0,
          position: positionRef.current,
        };
        sendRef.current({ type: "gunMove", payload });
      }
      wasMoving = moving;
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  const updateCrosshair = useCallback((pos: Vec2) => {
    crosshairRef.current = pos;
    setCrosshair(pos);
  }, []);

  const onMouseMove = useCallback<UseGunInput["onMouseMove"]>(
    (e) => {
      // The mouse is over the (possibly rotated) view; the crosshair and aim are kept in world coordinates.
      updateCrosshair(
        viewToWorld(clientToArena(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect()), playerColor),
      );
    },
    [updateCrosshair, playerColor],
  );

  const onShoot = useCallback(() => {
    const from = positionRef.current;
    sendRef.current({
      type: "shot",
      payload: { from: { ...from }, aim: aimVector(from, crosshairRef.current) },
    });
  }, []);

  const reconcile = useCallback((pos: Vec2) => {
    positionRef.current = { ...pos };
  }, []);

  return {
    state: { keysPressed },
    onMouseMove,
    onShoot,
    updateCrosshair,
    crosshair,
    positionRef,
    reconcile,
  };
}
