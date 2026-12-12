import type { CaptainEntry } from "@/lib/api";
import type { Place } from "./world";

export type Encounter =
  | { readonly kind: "patrol"; readonly id: number }
  | { readonly kind: "captain"; readonly captain: CaptainEntry; readonly rank: number | null }
  | { readonly kind: "place"; readonly place: Place };
