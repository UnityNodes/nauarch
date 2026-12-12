import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RotateGate } from "./RotateGate";

type Listener = (e: { matches: boolean }) => void;

function fakeMedia(initial: boolean) {
  const listeners = new Set<Listener>();
  const mql = {
    matches: initial,
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
  };
  vi.stubGlobal("matchMedia", vi.fn(() => mql));
  return (next: boolean) => {
    mql.matches = next;
    for (const l of listeners) l({ matches: next });
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("rotate gate", () => {
  it("asks a phone held upright to turn sideways", () => {
    fakeMedia(true);
    render(<RotateGate active />);
    expect(screen.getByRole("dialog", { name: "Turn your phone sideways" })).toBeTruthy();
  });

  it("lets the game through once the phone is turned", () => {
    const turn = fakeMedia(true);
    render(<RotateGate active />);
    act(() => turn(false));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("stays out of the way on the landing page", () => {
    fakeMedia(true);
    render(<RotateGate active={false} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
