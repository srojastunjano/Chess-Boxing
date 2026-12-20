import { useState } from "react";
import { ChessBoard } from "../../../components/ChessBoard";
import "../ui/ui.css";

export const title = "Chess board";

interface Scenario {
  name: string;
  fens: string[];
  /** Step to show first. */
  start?: number;
  /** Game status of the last position. */
  finalStatus?: string;
}

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const SCENARIOS: Scenario[] = [
  { name: "Start", fens: [START] },
  {
    name: "Opening, captures and checks",
    fens: [
      START,
      "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
      "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
      "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
      "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
      "r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4",
      "r1bqkbnr/1ppp1ppp/p1B5/4p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4",
      "r1bqkbnr/1pp2ppp/p1p5/4p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 5",
      "r1bqkbnr/1pp2ppp/p1p5/4N3/4P3/8/PPPP1PPP/RNBQK2R b KQkq - 0 5",
      "r1b1kbnr/1pp2ppp/p1p5/4N3/3qP3/8/PPPP1PPP/RNBQK2R w KQkq - 1 6",
      "r1b1kbnr/1pp2ppp/p1p5/8/3qP3/5N2/PPPP1PPP/RNBQK2R b KQkq - 2 6",
      "r1b1kbnr/1pp2ppp/p1p5/8/4q3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 7",
      "r1b1kbnr/1pp2ppp/p1p5/8/4q3/5N2/PPPPQPPP/RNB1K2R b KQkq - 1 7",
      "r1b1kbnr/1pp2ppp/p1p5/8/8/5N2/PPPPqPPP/RNB1K2R w KQkq - 0 8",
      "r1b1kbnr/1pp2ppp/p1p5/8/8/5N2/PPPPKPPP/RNB4R b kq - 0 8",
    ],
  },
  {
    name: "Check (Qxe4+)",
    fens: [
      "r1b1kbnr/1pp2ppp/p1p5/8/3qP3/5N2/PPPP1PPP/RNBQK2R b KQkq - 2 6",
      "r1b1kbnr/1pp2ppp/p1p5/8/4q3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 7",
    ],
    start: 1,
  },
  {
    name: "Castling",
    fens: ["r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1", "2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2"],
  },
  { name: "Promotion", fens: ["1r5k/P7/8/8/8/8/8/K7 w - - 0 1", "1Q5k/8/8/8/8/8/8/K7 b - - 0 1"] },
  {
    name: "En passant",
    fens: [
      "rnbqkbnr/1pppp1pp/p7/4Pp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3",
      "rnbqkbnr/1pppp1pp/p4P2/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3",
    ],
  },
  {
    name: "Checkmate",
    fens: [
      "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
      "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
    ],
    start: 1,
    finalStatus: "checkmate",
  },
];

/** Dev-only: steps ChessBoard through short move sequences in both orientations (no server). */
export default function BoardTarget() {
  const [idx, setIdx] = useState(0);
  const [step, setStep] = useState(0);
  const [color, setColor] = useState<"w" | "b">("w");
  const [moves, setMoves] = useState<string[]>([]);
  const s = SCENARIOS[idx];
  const pick = (i: number) => {
    setIdx(i);
    setStep(SCENARIOS[i].start ?? 0);
    setMoves([]);
  };
  const btn = (label: string, on: boolean, click: () => void, disabled = false) => (
    <button type="button" className="tui-btn" aria-pressed={on} disabled={disabled} onClick={click}>{label}</button>
  );
  const last = step === s.fens.length - 1;
  return (
    <div style={{ "--hud-height": "170px" } as React.CSSProperties}>
      <div className="tui-bar">
        <span>{SCENARIOS.map((x, i) => <span key={x.name}>{btn(x.name, i === idx, () => pick(i))} </span>)}</span>
      </div>
      <div className="tui-bar">
        <span>{btn("White view", color === "w", () => setColor("w"))} {btn("Black view", color === "b", () => setColor("b"))}</span>
        <span>
          {btn("Back", false, () => setStep(step - 1), step === 0)} {btn("Next", false, () => setStep(step + 1), last)} {btn("Reset", false, () => setStep(s.start ?? 0))}
          {" "}Step {step + 1} / {s.fens.length}
        </span>
        <small>Sent moves: {moves.length ? moves.join(", ") : "none (click a piece, then a square; legality is server-side)"}</small>
      </div>
      <div style={{ display: "flex", justifyContent: "center" }}>
      <ChessBoard
        fen={s.fens[step]}
        whiteTime={15 * 60_000}
        blackTime={14 * 60_000 + 20_000}
        playerColor={color}
        onMove={(from, to) => setMoves((m) => [...m, `${from}${to}`])}
        gameStatus={last ? s.finalStatus : undefined}
        error={null}
      />
      </div>
    </div>
  );
}
