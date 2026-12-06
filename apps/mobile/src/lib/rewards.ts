import type { Rewards } from "../api/types";

type Listener = (rewards: Rewards) => void;
const listeners = new Set<Listener>();

/** The API client calls this whenever a response says the user earned something. */
export function emitRewards(rewards: Rewards) {
  listeners.forEach((fn) => fn(rewards));
}

export function onRewards(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
