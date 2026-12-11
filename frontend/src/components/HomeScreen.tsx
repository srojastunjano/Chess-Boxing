import { useState } from "react";
import type { FormEvent } from "react";

interface Props {
  disabled: boolean;
  onJoin: (roomCode: string) => void;
}

const ROOM_CODE_LENGTH = 6;

export function HomeScreen({ disabled, onJoin }: Props) {
  const [code, setCode] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length === ROOM_CODE_LENGTH) onJoin(code);
  };

  return (
    <form onSubmit={submit}>
      <h1>Chess-Boxing</h1>
      <label>
        Room code{" "}
        <input
          value={code}
          autoFocus
          onChange={(e) =>
            setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, ROOM_CODE_LENGTH))
          }
        />
      </label>
      <button type="submit" disabled={disabled || code.length !== ROOM_CODE_LENGTH}>
        Join
      </button>
    </form>
  );
}
