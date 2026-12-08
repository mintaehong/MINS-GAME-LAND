import { LocalizedText as Text } from "./localization";
import React from "react";
import { Pressable, StyleSheet } from "react-native";
import { colors as c } from "./theme";

export default function GameButton({ label, onPress, secondary = false, dark = false }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.action, secondary && styles.secondary, dark && styles.stop, pressed && styles.pressed]}>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: { minHeight: 58, borderWidth: 2, borderBottomWidth: 5, borderColor: c.text, borderRadius: 18, backgroundColor: c.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  secondary: { backgroundColor: c.purpleLight, borderBottomWidth: 4, borderColor: c.text },
  stop: { backgroundColor: c.background, borderColor: c.primary },
  label: { color: c.text, fontSize: 18, fontWeight: "900", letterSpacing: -.3 },
  pressed: { transform: [{ scale: .95 }] },
});
