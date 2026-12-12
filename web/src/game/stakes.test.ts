import { describe, expect, it } from "vitest";
import { answeredShots, leaveText, stakesText } from "./stakes";

describe("leaving a battle", () => {
  const base = { duel: false, answered: 5, scoredShots: 20, stake: "7", foe: "Vice-Admiral Sorn" };

  it("returns the entry before the battle counts", () => {
    expect(leaveText(base)).toBe("Fewer than 20 shots have been answered, so leaving ends the battle unscored and your 7 gold entry comes back to you.");
  });

  it("loses the entry once the battle counts", () => {
    expect(leaveText({ ...base, answered: 20 })).toBe("Leaving strikes your colours. The battle counts as lost and your 7 gold entry goes to his treasury.");
  });

  it("records nothing for an early duel and a loss for a late one", () => {
    expect(leaveText({ ...base, duel: true })).toMatch(/without a win or a loss/);
    expect(leaveText({ ...base, duel: true, answered: 30 })).toBe("Leaving strikes your colours. The duel counts as lost, unless your friend then fails to open their board in time.");
  });

  it("explains both cases while the rules are still loading", () => {
    expect(leaveText({ ...base, scoredShots: null })).toMatch(/already counts is lost.*comes back/);
  });

  it("does not count the shot still in the air", () => {
    expect(answeredShots(20, 42)).toBe(19);
    expect(answeredShots(20, null)).toBe(20);
  });
});

describe("battle stakes", () => {
  it("names the bounty of the captain you face and when the entry is lost", () => {
    expect(stakesText("16", "5", 20)).toBe("Win once 20 shots have been answered: your entry back and about +16 gold (5% of his treasury when it ends, capped). Lose once 20 shots have been answered: your 5 gold entry goes to his treasury.");
  });

  it("leaves out an unknown bounty", () => {
    expect(stakesText("", "5", null)).toBe("Lose once the battle counts: your 5 gold entry goes to his treasury.");
  });
});
