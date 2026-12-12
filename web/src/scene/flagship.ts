export const FLAGSHIP_LENGTH = 4;

export const RANK_FLAGSHIP: Readonly<Record<string, string>> = { Admiral: "fleet/ship-5" };

export function flagshipFor(rank: string | null | undefined): string | null {
  return (rank && RANK_FLAGSHIP[rank]) || null;
}
