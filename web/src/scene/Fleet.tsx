import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { REVEAL_END } from "./grid";
import { BAKED_LIVERY, useFlagshipProto, useShipProtos } from "./models";
import { shipKey, useRuntime } from "./runtime";
import { ShipActor } from "./ships";
import type { Hullset, ShipLook, Side } from "./types";

interface FleetProps {
  readonly side: Side;
  readonly ships: readonly (readonly number[])[];
  readonly sunk: readonly boolean[];
  readonly look?: ShipLook | null;
  readonly hulls?: Hullset;
  readonly surfaced?: boolean;
  readonly flagship?: string | null;
}

export function Fleet(props: FleetProps) {
  return props.ships.length > 0 ? <AfloatFleet {...props} /> : null;
}

function AfloatFleet({ side, ships, sunk, look = null, hulls = "brine", surfaced = false, flagship = null }: FleetProps) {
  const runtime = useRuntime();
  const protos = useShipProtos(hulls);
  const flag = useFlagshipProto(flagship, hulls);
  const rig = look?.rig ?? "plain";
  const shape = JSON.stringify(ships);

  const actors = useMemo(() => {
    const risen = surfaced || runtime.reveal.progress >= REVEAL_END;
    const baked = BAKED_LIVERY.has(hulls);
    const fleet = JSON.parse(shape) as number[][];
    return fleet.flatMap((cells) => {
      const proto = flagship && cells.length === flag.length ? flag.proto : protos.get(cells.length);
      return proto ? [new ShipActor(proto, cells, side, risen, rig, baked)] : [];
    });
  }, [shape, protos, side, runtime, rig, hulls, surfaced, flagship, flag]);

  useEffect(() => {
    for (const a of actors) for (const c of a.cells) runtime.ships.set(shipKey(side, c), a);
    return () => {
      for (const a of actors) {
        for (const c of a.cells) if (runtime.ships.get(shipKey(side, c)) === a) runtime.ships.delete(shipKey(side, c));
        a.dispose();
      }
    };
  }, [actors, runtime, side]);

  useEffect(() => {
    if (side === "mine" || look) for (const a of actors) a.setLook(look);
  }, [actors, side, look]);

  useEffect(() => {
    actors.forEach((a, i) => {
      a.sunk = sunk[i] ?? false;
    });
  }, [actors, sunk]);

  useFrame(({ clock }, delta) => {
    const frame = {
      t: clock.elapsedTime,
      dt: Math.min(delta, 0.05),
      waves: runtime.waves,
      reduced: runtime.reduced,
      reveal: runtime.reveal.progress,
      bubble: (x: number, z: number) => runtime.effects.emitBubble(x, z),
      glint: (x: number, y: number, z: number, color: string) => runtime.effects.emitGlint(x, y, z, color),
    };
    for (const a of actors) a.update(frame);
  });

  return (
    <>
      {actors.map((a, i) => (
        <primitive key={i} object={a.root} />
      ))}
    </>
  );
}
