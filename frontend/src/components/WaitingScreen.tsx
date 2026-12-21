import { useEffect, useRef, useState } from "react";
import { RoomCode } from "./screens/RoomCode";
import { SceneCharacter } from "./screens/SceneCharacter";
import { Sign } from "./screens/Sign";
import "./screens/screens.css";

const COPIED_MS = 1500;

export function WaitingScreen({ roomCode }: { roomCode: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = () => {
    navigator.clipboard?.writeText(roomCode).then(
      () => {
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), COPIED_MS);
      },
      () => {},
    );
  };

  return (
    <div className="scene">
      <div className="scene-content">
        <Sign title="Waiting for your opponent">
          <RoomCode chars={roomCode} label={`Room code ${roomCode}`} />
          <button type="button" className="go" onClick={copy}>
            {copied ? "Copied" : "Copy code"}
          </button>
          <small>Send this code to a friend. The match starts when they join.</small>
          <p className="waiting-status">Waiting for opponent... (room {roomCode})</p>
        </Sign>
      </div>
      <div className="scene-chars scene-chars--mid">
        <SceneCharacter piece="pawn" team="p1" size={190} />
        <SceneCharacter piece="pawn" team="p2" size={190} silhouette />
      </div>
    </div>
  );
}
