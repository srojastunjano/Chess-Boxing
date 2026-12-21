import type { TeamId } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { CharacterCanvas } from "../../art/CharacterCanvas";
import type { Pose } from "../../art/pose";

/** A team character for the title scenes; P2's idle is desynced from P1's. `silhouette` is the unseen opponent. */
export function SceneCharacter({ piece, team, size, pose, silhouette }: { piece: Piece; team: TeamId; size: number; pose?: Pose; silhouette?: boolean }) {
  const character = <CharacterCanvas piece={piece} team={team} size={size} pose={pose} seed={team === "p1" ? 0.3 : 1.1} />;
  return silhouette ? <div className="scene-silhouette">{character}</div> : character;
}
