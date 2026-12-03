import { useState } from "react";
import type { FormEvent } from "react";

interface Props {
  disabled: boolean;
  onJoin: (roomCode: string) => void;
}

export function HomeScreen({ disabled, onJoin }: Props) {
  const [code, setCode] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (code.length > 0) onJoin(code);
  };

  return (
    <form onSubmit={submit}>
      <h1>Chess-Boxing</h1>
      <label>
        Room code{" "}
        <input
          value={code}
          maxLength={8}
          autoFocus
          onChange={(e) => setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase())}
        />
      </label>
      <button type="submit" disabled={disabled || code.length === 0}>
        Join
      </button>
    </form>
  );
}
