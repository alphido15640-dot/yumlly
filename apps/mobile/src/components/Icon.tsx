import { Ionicons as ExpoIonicons } from "@expo/vector-icons";
import glyphMap from "@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore: untyped vendor module
import createIconSet from "@expo/vector-icons/build/vendor/react-native-vector-icons/lib/create-icon-set";
import { Platform } from "react-native";

/**
 * Icons on phones draw straight from the Ionicons font embedded in the app at build time
 * (see the expo-font plugin in app.json), so they appear instantly and never depend on a
 * runtime font download. The web build keeps @expo/vector-icons' own loader.
 */
const NativeIonicons = createIconSet(glyphMap, "Ionicons", "Ionicons.ttf");

export const Ionicons = (Platform.OS === "web" ? ExpoIonicons : NativeIonicons) as typeof ExpoIonicons;

export function isIconName(name: string): name is keyof typeof ExpoIonicons.glyphMap {
  return Object.prototype.hasOwnProperty.call(glyphMap, name);
}
