import { LocalizedText as Text, translate } from "./localization";
import React, { useEffect, useRef } from "react";
import { Animated, Image, Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors as c } from "./theme";

const sprite = require("./assets/mascot/min-sprites.png");
const closePose = require("./assets/mascot/min-close.png");
const failPose = require("./assets/mascot/min-fail.png");
const loafPose = require("./assets/mascot/min-loaf.png");
const poses = { play: 0, cheer: 1, worry: 2 };
const reactions = {
  record: { mood: "cheer", tone: c.yellowLight, label: "신기록에 기뻐하는 민이" },
  success: { mood: "cheer", tone: c.green, label: "성공을 축하하는 민이" },
  close: { mood: "close", tone: c.skyLight, label: "아쉬워하는 민이" },
  fail: { mood: "fail", tone: c.pink, label: "실패해서 속상한 민이" },
};

export function MinMascot({ size, mood = "play" }) {
  const cutout = mood === "close" ? closePose : mood === "fail" ? failPose : null;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"
      style={[styles.spriteWindow, { width: size, height: size }]}>
      <Image source={cutout ?? sprite} fadeDuration={0} resizeMode={cutout ? "contain" : "stretch"} style={{
        width: cutout ? size : size * 3, height: size, transform: [{ translateX: cutout ? 0 : -size * poses[mood] }],
      }} />
    </View>
  );
}

export function runReaction({ record = false, success = false, close = false }) {
  return record ? "record" : success ? "success" : close ? "close" : "fail";
}

export function StackPuppy({ width, height }) {
  return <Image accessible={false} fadeDuration={0} source={loafPose} resizeMode="stretch" style={{ width, height }} />;
}

export function MinReaction({ outcome, size = 112 }) {
  const reaction = reactions[outcome];
  const motion = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    motion.setValue(0);
    const spring = Animated.spring(motion, { toValue: 1, speed: 19, bounciness: outcome === "record" ? 10 : 5, useNativeDriver: true });
    spring.start();
    return () => spring.stop();
  }, [motion, outcome]);

  return (
    <Animated.View accessibilityRole="image" accessibilityLabel={translate(reaction.label)} testID={`min-reaction-${outcome}`}
      pointerEvents="none" style={[styles.reaction, { width: size, height: size, transform: [
        { scale: motion.interpolate({ inputRange: [0, 1], outputRange: [.78, 1] }) },
      ] }]}>
      <View style={[styles.reactionHalo, { width: size * .78, height: size * .78, backgroundColor: reaction.tone }]} />
      {outcome === "record" && <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill} accessible={false}>
        <Path d="M14 10l2 5 5 2-5 2-2 5-2-5-5-2 5-2zm72 48 2 6 6 2-6 2-2 6-2-6-6-2 6-2z"
          fill={c.primary} stroke={c.text} strokeWidth="1.6" strokeLinejoin="round" />
      </Svg>}
      <MinMascot size={size * .9} mood={reaction.mood} />
    </Animated.View>
  );
}

export function GameHeader({ title, onExit, mood = "play", outcome, dark = false }) {
  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={translate("게임 목록")} onPress={onExit}
        style={({ pressed }) => [styles.back, dark && styles.darkBack, pressed && styles.pressed]}>
        <Svg height={20} width={20} viewBox="0 0 20 20" accessible={false}>
          <Path d="M17 10H4m0 0 6-6m-6 6 6 6" fill="none" stroke={c.text} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Pressable>
      <Text accessibilityRole="header" style={[styles.title, dark && styles.darkTitle]}>{title}</Text>
      <View pointerEvents="none" style={[styles.avatar, dark && styles.darkAvatar]}>
        <MinMascot mood={outcome ? reactions[outcome].mood : mood} size={38} />
      </View>
    </View>
  );
}

export const gameUI = StyleSheet.create({
  hud: {
    backgroundColor: c.white, borderColor: c.line, borderWidth: 1.5, borderBottomWidth: 3,
    borderRadius: 15, paddingVertical: 6, paddingHorizontal: 12, minHeight: 42,
  },
  caption: { color: c.muted, fontSize: 13, fontWeight: "800" },
  number: { color: c.text, fontSize: 22, fontWeight: "900", fontVariant: ["tabular-nums"] },
  arena: { borderRadius: 24, borderWidth: 2, borderColor: c.text },
  track: { height: 7, borderRadius: 5, overflow: "hidden", backgroundColor: c.secondary },
  press: { transform: [{ scale: .95 }] },
});

const styles = StyleSheet.create({
  spriteWindow: { overflow: "hidden" },
  reaction: { alignItems: "center", justifyContent: "center", alignSelf: "center" },
  reactionHalo: { position: "absolute", borderRadius: 999 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 46, gap: 10 },
  back: {
    width: 44, height: 44, borderRadius: 14, borderWidth: 1.5, borderBottomWidth: 3,
    borderColor: c.text, backgroundColor: c.yellowLight, alignItems: "center", justifyContent: "center",
  },
  darkBack: { backgroundColor: c.primary },
  pressed: { transform: [{ scale: .93 }] },
  title: { flexShrink: 1, color: c.text, fontSize: 22, fontWeight: "900", letterSpacing: -.8, textAlign: "center" },
  darkTitle: { color: c.background },
  avatar: {
    width: 44, height: 44, borderRadius: 14, backgroundColor: c.skyLight,
    borderColor: c.line, borderWidth: 1.5, alignItems: "center", justifyContent: "center",
  },
  darkAvatar: { backgroundColor: c.secondary, borderColor: c.secondary },
});
