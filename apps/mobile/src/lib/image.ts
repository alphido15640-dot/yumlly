import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export type PickedImage = { uri: string; base64: string };

/** Shrink to max 1280 px wide JPEG so uploads and AI calls stay fast. */
export async function compress(uri: string): Promise<PickedImage> {
  const result = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1280 } }], {
    compress: 0.7,
    format: ImageManipulator.SaveFormat.JPEG,
    base64: true
  });
  return { uri: result.uri, base64: `data:image/jpeg;base64,${result.base64}` };
}

export async function pickFromLibrary(): Promise<PickedImage | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsEditing: false });
  if (res.canceled || !res.assets?.[0]) return null;
  return compress(res.assets[0].uri);
}
