import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TrayShip } from "./TrayShip";

describe("TrayShip", () => {
  it("draws one sail per mast in the skin colour and a fire on every hit cell", () => {
    const { container } = render(<TrayShip length={3} state="damaged" hits={[true, false, true]} colours={{ sail: "#123456" }} />);
    expect(container.querySelectorAll('path[fill="#123456"]')).toHaveLength(2);
    expect(container.querySelectorAll('circle[fill="#ff6a2b"]')).toHaveLength(2);
  });

  it("shows a sunk ship as a bare dark hull with no sails, pennant or fire", () => {
    const { container } = render(<TrayShip length={2} state="sunk" hits={[true, true]} colours={{ sail: "#123456", flag: "#abcdef" }} />);
    expect(container.querySelector('path[fill="#123456"]')).toBeNull();
    expect(container.querySelector('path[fill="#abcdef"]')).toBeNull();
    expect(container.querySelector('circle[fill="#ff6a2b"]')).toBeNull();
    expect(container.querySelector('path[fill="#3a3430"]')).not.toBeNull();
  });

  it("puts a single sail amidships on the smallest ship", () => {
    const { container } = render(<TrayShip length={1} colours={{ sail: "#123456" }} />);
    expect(container.querySelectorAll('path[fill="#123456"]')).toHaveLength(1);
    expect(container.querySelector("svg")?.getAttribute("viewBox")).toBe("0 0 100 100");
  });
});
