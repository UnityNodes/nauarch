import { ANSWER_GAS, FIRE_GAS, PLAYER_GAS } from "./realm";

export const CHALLENGE_STORAGE_BYTES = 11_096;
const UGNOT_PER_GNOT = 1_000_000;

export interface ChainPrices {
  readonly gasUgnot: number;
  readonly gasUnits: number;
  readonly storageUgnotPerByte: number;
}

export interface BattleCost {
  readonly openUgnot: number;
  readonly moveUgnot: number;
}

export function battleCost(p: ChainPrices): BattleCost {
  const gas = (units: number): number => Math.ceil((units * p.gasUgnot) / p.gasUnits);
  return {
    openUgnot: gas(PLAYER_GAS) + CHALLENGE_STORAGE_BYTES * p.storageUgnotPerByte,
    moveUgnot: Math.ceil((gas(FIRE_GAS) + gas(ANSWER_GAS)) / 2),
  };
}

export function gnot(ugnot: number): string {
  const v = ugnot / UGNOT_PER_GNOT;
  return `${v.toFixed(v >= 0.1 ? 2 : 3)} GNOT`;
}

export function costLine(c: BattleCost): string {
  return `Paid from your wallet: about ${gnot(c.openUgnot)} to open the battle, most of it a storage deposit, then about ${gnot(c.moveUgnot)} a move.`;
}
