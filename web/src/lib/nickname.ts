export const NICK_MIN = 3;
export const NICK_MAX = 24;
export const NICK_HINT = `${NICK_MIN} to ${NICK_MAX} letters, digits, _ or -, with single spaces between words, starting with a letter but not with g1`;

const SHAPE = new RegExp(`^[A-Za-z][A-Za-z0-9 _-]{${NICK_MIN - 1},${NICK_MAX - 1}}$`);

export function validNickname(nick: string): boolean {
  return SHAPE.test(nick) && !nick.endsWith(" ") && !nick.includes("  ") && !nick.toLowerCase().startsWith("g1");
}
