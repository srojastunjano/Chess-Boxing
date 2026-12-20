import { useState } from "react";
import type { FormEvent } from "react";
import { RoomCode, ROOM_CODE_LENGTH } from "./screens/RoomCode";
import { SceneCharacter } from "./screens/SceneCharacter";
import { Sign } from "./screens/Sign";
import "./screens/screens.css";

interface Props {
  disabled: boolean;
  onJoin: (roomCode: string) => void;
}

export function HomeScreen({ disabled, onJoin }: Props) {
  const [code, setCode] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length === ROOM_CODE_LENGTH) onJoin(code);
  };

  return (
    <div className="scene">
      <div className="scene-content">
        <h1 className="logo">Chess-Boxing</h1>
        <form onSubmit={submit}>
          <Sign title="Join a match" hanging>
            <div className="code-field">
              <div aria-hidden="true">
                <RoomCode chars={code} active={Math.min(code.length, ROOM_CODE_LENGTH - 1)} />
              </div>
              <input
                value={code}
                aria-label="Room code"
                autoFocus
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                onChange={(e) =>
                  setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, ROOM_CODE_LENGTH))
                }
              />
            </div>
            <button type="submit" className="go" disabled={disabled || code.length !== ROOM_CODE_LENGTH}>
              Join
            </button>
            <small>Enter the {ROOM_CODE_LENGTH}-character room code from your opponent.</small>
          </Sign>
        </form>
      </div>
      <div className="scene-chars">
        <SceneCharacter piece="knight" team="p1" size={200} />
        <SceneCharacter piece="knight" team="p2" size={200} />
      </div>
    </div>
  );
}
