import { TileCell, TileLayerId } from "../types/game";

export interface AutoTileNeighbors {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
  mask: number; // bitmask: top=1, right=2, bottom=4, left=8
}

/**
 * Computes 4-neighbor bitmask for auto-tiling within a specific tile layer.
 */
export function computeAutoTileNeighbors(
  tiles: TileCell[],
  col: number,
  row: number,
  layer: TileLayerId = "ground",
): AutoTileNeighbors {
  const has = (c: number, r: number) =>
    tiles.some((t) => t.col === c && t.row === r && (t.layer ?? "ground") === layer);

  const top = has(col, row - 1);
  const right = has(col + 1, row);
  const bottom = has(col, row + 1);
  const left = has(col - 1, row);

  const mask = (top ? 1 : 0) | (right ? 2 : 0) | (bottom ? 4 : 0) | (left ? 8 : 0);
  return { top, right, bottom, left, mask };
}
