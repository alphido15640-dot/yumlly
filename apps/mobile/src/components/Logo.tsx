import React from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors, radius } from "../theme";
import art from "./logoArt.json";

/** SVG path covering every horizontal run of pixels in a bitmap, offset by (x, y). */
function path(bitmap: string[], x = 0, y = 0, cell = 1) {
  return bitmap
    .flatMap((row, j) =>
      [...row.matchAll(/x+/g)].map((m) => `M${x + m.index! * cell} ${y + j * cell}h${m[0].length * cell}v${cell}h-${m[0].length * cell}z`)
    )
    .join("");
}

// Name under the apple (apple at twice the pixel size), or beside it.
const LAYOUTS = {
  mark: { width: 11, height: 13, d: path(art.apple) },
  stacked: { width: 39, height: 37, d: path(art.apple, 8.5, 0, 2) + path(art.word, 0, 30) },
  horizontal: { width: 54, height: 13, d: path(art.apple) + path(art.word, 15, 4) }
};

/** The logo on its black tile, for use on light screens. */
export function LogoBadge({ layout = "horizontal", width, style }: { layout?: keyof typeof LAYOUTS; width: number; style?: StyleProp<ViewStyle> }) {
  const pad = Math.max(7, Math.round(width * (layout === "horizontal" ? 0.09 : 0.2)));
  return (
    <View style={[{ alignSelf: "flex-start", backgroundColor: colors.ink, borderRadius: radius.sm + 2, paddingHorizontal: pad, paddingVertical: Math.round(pad * 0.8) }, style]}>
      <Logo layout={layout} width={width} />
    </View>
  );
}

/** The Yumlly pixel logo. White on black is the brand's primary variant. */
export function Logo({ layout = "horizontal", width, color = colors.white }: { layout?: keyof typeof LAYOUTS; width: number; color?: string }) {
  const { width: w, height: h, d } = LAYOUTS[layout];
  return (
    <Svg width={width} height={(width * h) / w} viewBox={`0 0 ${w} ${h}`} accessibilityLabel="Yumlly">
      <Path d={d} fill={color} />
    </Svg>
  );
}
