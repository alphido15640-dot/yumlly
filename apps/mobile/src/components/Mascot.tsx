import React from "react";
import Svg, { Path } from "react-native-svg";
import { colors } from "../theme";
import art from "./logoArt.json";

/** How the apple feels about the streak. */
export type Mood = "happy" | "worried" | "sad" | "sleepy" | "frozen";

const base: string[] = art.apple;
const swap = (rows: Record<number, string>) => base.map((row, i) => rows[i] ?? row);

// The same pixel apple as the logo, with its face changed. Frozen adds ice crystals around it.
const FACES: Record<Mood, string[]> = {
  happy: base,
  worried: swap({ 9: ".xxxxxxxxx." }), // a flat mouth
  sad: swap({ 9: ".xxx...xxx.", 10: ".xx.xxx.xx." }), // a frown
  sleepy: swap({ 6: "xxxxxxxxxxx" }), // eyes shut
  frozen: swap({ 6: "xxxxxxxxxxx" })
};
const CRYSTALS: Array<[number, number]> = [[0, 0], [10, 0], [0, 12], [10, 12], [9, 4], [1, 4]];

function pathFor(bitmap: string[], extra: Array<[number, number]> = []) {
  const rows = bitmap.flatMap((row, y) => [...row.matchAll(/x+/g)].map((m) => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`));
  return rows.join("") + extra.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join("");
}

/** The Yumlly apple as a character. `size` is its width in points. */
export function Mascot({ mood = "happy", size = 56, color = colors.ink }: { mood?: Mood; size?: number; color?: string }) {
  return (
    <Svg width={size} height={(size * 13) / 11} viewBox="0 0 11 13" accessibilityLabel={`Yumlly apple, ${mood}`}>
      <Path d={pathFor(FACES[mood], mood === "frozen" ? CRYSTALS : [])} fill={color} />
    </Svg>
  );
}

const STAR = ["..x..", "..x..", "xxxxx", ".xxx.", ".x.x."];

/** One pixel star per streak tier reached. */
export function PixelStars({ count, total = 8, size = 9, color = colors.ink, dim = colors.faint }: { count: number; total?: number; size?: number; color?: string; dim?: string }) {
  return (
    <Svg width={((total * 6 - 1) / 5) * size} height={size} viewBox={`0 0 ${total * 6 - 1} 5`}>
      {Array.from({ length: total }, (_, i) => (
        <Path key={i} d={pathFor(STAR).replace(/M(\d+) /g, (_m, x) => `M${Number(x) + i * 6} `)} fill={i < count ? color : dim} />
      ))}
    </Svg>
  );
}
