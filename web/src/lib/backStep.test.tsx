import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBackStep } from "./backStep";

function popTo(state: unknown) {
  window.history.replaceState(state, "");
  window.dispatchEvent(new PopStateEvent("popstate", { state }));
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "");
});

describe("back step", () => {
  it("closes the step when the browser goes back", () => {
    const close = vi.fn();
    renderHook(({ open }) => useBackStep(open, close), { initialProps: { open: true } });
    act(() => popTo(null));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("ignores a pop that lands on another step entry", () => {
    const close = vi.fn();
    renderHook(() => useBackStep(true, close));
    act(() => popTo({ nauarchStep: true }));
    expect(close).not.toHaveBeenCalled();
  });

  it("pushes one history entry while open and gives it back when closed in the app", () => {
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    const start = window.history.length;
    const { rerender } = renderHook(({ open }) => useBackStep(open, vi.fn()), { initialProps: { open: true } });
    expect(window.history.length).toBe(start + 1);
    rerender({ open: false });
    expect(back).toHaveBeenCalledTimes(1);
    back.mockRestore();
  });

  it("does nothing while closed", () => {
    const start = window.history.length;
    renderHook(() => useBackStep(false, vi.fn()));
    expect(window.history.length).toBe(start);
  });
});
