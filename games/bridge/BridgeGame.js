import { LocalizedText as Text } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import Svg, { Path } from "react-native-svg";
import GameButton from "../../GameButton";
import { colors as c } from "../../theme";
import { GameHeader, MinMascot, MinReaction, runReaction, gameUI } from "../../GameChrome";

const recordKey = "bridge-game.best-points";
const previewCount = 5;
const stepLimit = (steps) => Math.max(550, 1900 - steps * 45);
const pointsFor = (milliseconds) => milliseconds <= 250 ? 20 : 10;
const lanes = ["left", "right"];

function addStone(path) {
  const last = path.at(-1);
  const repeated = path.length >= 3 && path.slice(-3).every((lane) => lane === last);
  return repeated ? lanes.find((lane) => lane !== last) : lanes[Math.floor(Math.random() * lanes.length)];
}

function initialRun() {
  const path = [];
  while (path.length < previewCount) path.push(addStone(path));
  return { phase: "ready", path, steps: 0, points: 0, combo: 0, lane: null, from: null, missed: null };
}

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

function Stone({ size, next }) {
  return (
    <Svg width={size} height={size * .56} viewBox="0 0 100 56" accessible={false}>
      <Path d="M7 34 17 18 41 10 72 13 90 24 94 39 79 50 35 51 12 44Z"
        fill={next ? c.primary : c.secondary} stroke={c.text} strokeWidth="2.5" strokeLinejoin="round" />
      <Path d="M7 30 19 15 42 7 70 10 88 20 93 34 78 42 34 43 12 38Z"
        fill={next ? c.background : c.surface} stroke={c.text} strokeWidth="2.5" strokeLinejoin="round" />
      <Path d="m30 23 11-5 13 1m18 10 5-2" fill="none" stroke={c.muted} strokeWidth="2" strokeLinecap="round" opacity=".55" />
    </Svg>
  );
}

export default function BridgeGame({ onExit }) {
  const { width, height } = useWindowDimensions();
  const boardWidth = Math.min(width - 36, 370);
  const boardHeight = Math.max(250, Math.min(height - 250, 420));
  const stepY = boardHeight * .14;
  const bottom = boardHeight * .78;
  const stoneSize = boardWidth * .28;
  const frogSize = stoneSize * .64;
  const laneX = (lane) => boardWidth * (lane === "left" ? .27 : lane === "right" ? .73 : .5);
  const current = useRef(null);
  if (!current.current) current.current = initialRun();
  const [run, setRun] = useState(current.current);
  const [best, setBest] = useState(null);
  const [remaining, setRemaining] = useState(1);
  const [record, setRecord] = useState(false);
  const deadline = useRef(0);
  const animation = useRef(new Animated.Value(1)).current;
  const bonusMotion = useRef(new Animated.Value(0)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const leap = useAudioPlayer(require("../../assets/audio/close.wav"));
  const splash = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const recordSound = useAudioPlayer(require("../../assets/audio/record.wav"));
  const timeout = useRef(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(recordKey).then((raw) => {
      const value = Number(raw);
      if (active) setBest(Number.isSafeInteger(value) && value > 0 ? value : 0);
    }).catch(() => { if (active) setBest(0); });
    return () => {
      active = false;
      animation.stopAnimation();
      bonusMotion.stopAnimation();
    };
  }, [animation, bonusMotion]);

  const playing = run.phase === "playing";
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const left = Math.max(0, deadline.current - performance.now());
      setRemaining(left / stepLimit(current.current.steps));
      if (left === 0) timeout.current();
    }, 45);
    return () => clearInterval(timer);
  }, [playing]);

  function update(next) {
    current.current = next;
    setRun(next);
  }

  function animate(duration, onFinish) {
    animation.stopAnimation();
    animation.setValue(0);
    Animated.timing(animation, { toValue: 1, duration, useNativeDriver: true }).start(({ finished }) => {
      if (finished) onFinish?.();
    });
  }

  function start() {
    if (best === null || !["ready", "done"].includes(current.current.phase)) return;
    animation.setValue(1);
    deadline.current = performance.now() + stepLimit(0);
    setRemaining(1);
    setRecord(false);
    update({ ...initialRun(), phase: "playing" });
    play(tap);
  }

  function finish(reason, lane) {
    const previous = current.current;
    if (previous.phase !== "playing") return;
    const improved = previous.points > best;
    setRecord(improved);
    update({ ...previous, phase: "falling", from: previous.lane, lane, missed: reason });
    animate(320, () => {
      update({ ...current.current, phase: "done", lane: null, from: null });
    });
    play(improved ? recordSound : splash);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    if (improved) {
      setBest(previous.points);
      AsyncStorage.setItem(recordKey, String(previous.points)).catch(() => {});
    }
  }
  timeout.current = () => finish("돌이 가라앉았어요!", current.current.lane);

  function jump(lane) {
    const previous = current.current;
    if (previous.phase !== "playing") return;
    const now = performance.now();
    if (now >= deadline.current) {
      timeout.current();
      return;
    }
    if (lane !== previous.path[0]) {
      finish("돌이 없는 곳에 뛰었어요!", lane);
      return;
    }
    const steps = previous.steps + 1;
    const earned = pointsFor(now - (deadline.current - stepLimit(previous.steps)));
    const combo = earned > 10 ? previous.combo + 1 : 0;
    deadline.current = now + stepLimit(steps);
    setRemaining(1);
    update({ ...previous, from: previous.lane, lane, steps, combo,
      points: previous.points + earned, path: [...previous.path.slice(1), addStone(previous.path)] });
    animate(145);
    if (combo > 0) {
      bonusMotion.stopAnimation();
      bonusMotion.setValue(0);
      Animated.timing(bonusMotion, { toValue: 1, duration: 460, useNativeDriver: true }).start();
    }
    play(leap);
    Haptics.selectionAsync().catch(() => {});
  }

  const done = run.phase === "done";
  useCompletedGameAd(done);
  const falling = run.phase === "falling";
  const pathMotion = playing && run.steps > 0 ? animation.interpolate({ inputRange: [0, 1], outputRange: [-stepY, 0] }) : 0;
  const jumpY = animation.interpolate({ inputRange: [0, .45, 1], outputRange: falling ? [0, -8, 36] : [0, -15, 0] });
  const jumpX = animation.interpolate({ inputRange: [0, 1], outputRange: [laneX(run.from), laneX(run.lane)] });
  const frogY = done ? boardHeight * .53 : bottom;
  const outcome = runReaction({ record, close: run.points > 0 && run.points >= best * .75 });

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} bounces={false} scrollEnabled={done}>
        <GameHeader title="징검다리" onExit={onExit} outcome={done ? outcome : undefined} mood={falling ? "worry" : "play"} />
        <View style={styles.hud}>
          <Text style={styles.caption}>점수 <Text style={styles.number}>{run.points}</Text></Text>
          <Text style={styles.caption}>건넌 돌 <Text style={styles.number}>{run.steps}</Text>개</Text>
          <Text style={styles.caption}>최고 <Text style={styles.number}>{best ?? "–"}</Text></Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.bar, { width: `${(done || falling ? 0 : remaining) * 100}%` }, remaining < .28 && styles.urgent]} />
        </View>
        <View style={styles.playArea}>
        <View style={[styles.river, { width: boardWidth, height: boardHeight }]}>
          <Svg width={boardWidth} height={boardHeight} viewBox="0 0 320 400" preserveAspectRatio="none" accessible={false} pointerEvents="none">
            <Path d="M-5 35q21-15 44 0t44 0m156 46q21-15 44 0t44 0M34 132q13-8 26 0t26 0m140 28q15-8 29 0t29 0M18 217q21-15 44 0t44 0m120 49q20-12 41 0t41 0M-9 324q22-13 44 0t44 0m109 55q17-12 34 0t34 0"
              stroke={c.sky} opacity=".9" strokeWidth="3" strokeLinecap="round" fill="none" />
          </Svg>
          {!done && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: pathMotion }] }]}>
            {run.path.map((lane, index) => (
              <View key={run.steps + index} style={[styles.object, { top: bottom - (index + 1) * stepY, left: laneX(lane) - stoneSize / 2, opacity: index === 0 ? 1 : .7 }]}>
                <Stone size={stoneSize} next={index === 0} />
              </View>
            ))}
          </Animated.View>}
          {done && <View pointerEvents="none" style={[styles.summary, { top: boardHeight * .13 }]}>
            <Text style={styles.summaryTitle}>{record ? "신기록!" : "도전 종료"}</Text>
            <Text style={styles.summaryScore}>{run.points}점</Text>
          </View>}
          <View pointerEvents="none" style={[styles.object, { top: frogY, left: laneX(falling ? run.from : run.lane) - stoneSize / 2,
            opacity: falling ? .25 : done ? 1 : .44 + remaining * .56, transform: [{ scale: done ? 1 : .78 + remaining * .22 }] }]}>
            <Stone size={stoneSize} />
          </View>
          {done ? <View pointerEvents="none" style={[styles.summary, { top: frogY - frogSize * 1.6 }]}>
            <MinReaction size={frogSize * 1.65} outcome={outcome} />
          </View> : <Animated.View pointerEvents="none" style={[styles.object, {
            top: frogY - frogSize * .71, left: -frogSize * .56,
            transform: [{ translateX: jumpX }, { translateY: jumpY }],
            opacity: falling ? animation.interpolate({ inputRange: [0, 1], outputRange: [1, .46] }) : 1,
          }]}>
            <MinMascot size={frogSize * 1.12} mood={falling ? "worry" : "play"} />
          </Animated.View>}
          {playing && run.combo > 0 && <Animated.View pointerEvents="none" style={[styles.bonus, {
            left: laneX(run.lane) - 54, top: bottom - 52,
            opacity: bonusMotion.interpolate({ inputRange: [0, .52, 1], outputRange: [1, 1, 0] }),
            transform: [{ translateY: bonusMotion.interpolate({ inputRange: [0, 1], outputRange: [0, -19] }) }],
          }]}>
            <Text style={styles.combo}>COMBO {run.combo}</Text>
            <Text style={styles.bonusPoints}>+20</Text>
          </Animated.View>}
          {playing && (
            <View style={styles.touchZones}>
              <Pressable accessible={false} onPress={() => jump("left")} style={styles.touchZone} />
              <Pressable accessible={false} onPress={() => jump("right")} style={styles.touchZone} />
            </View>
          )}
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.prompt}>
          {done || falling ? run.missed : "다음 돌이 있는 쪽을 눌러요"}
        </Text>
        </View>
        {playing ? (
          <View style={styles.actions}>
            {lanes.map((lane) => (
              <Pressable key={lane} accessibilityRole="button" onPress={() => jump(lane)}
                style={({ pressed }) => [styles.direction, pressed && styles.pressed]}>
                <Text style={styles.directionText}>{lane === "left" ? "← 왼쪽" : "오른쪽 →"}</Text>
              </Pressable>
            ))}
          </View>
        ) : falling ? <View style={styles.actionSpacer} /> : <GameButton label={done ? "다시 하기" : "시작"} onPress={start} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 10, gap: 10 },
  hud: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  playArea: { flexGrow: 1, justifyContent: "center", gap: 9 },
  caption: { ...gameUI.caption },
  number: { ...gameUI.number },
  track: { ...gameUI.track },
  bar: { height: 7, backgroundColor: c.primary },
  urgent: { backgroundColor: c.text },
  river: { ...gameUI.arena, alignSelf: "center", backgroundColor: c.skyLight, borderRadius: 26, overflow: "hidden" },
  object: { position: "absolute" },
  summary: { position: "absolute", left: 0, right: 0, alignItems: "center", gap: 4 },
  summaryTitle: { color: c.muted, fontSize: 16, fontWeight: "900" },
  summaryScore: { color: c.text, fontSize: 34, fontWeight: "900" },
  bonus: { position: "absolute", width: 108, alignItems: "center", gap: 2 },
  combo: { color: c.text, backgroundColor: c.primary, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, fontSize: 14, fontWeight: "900" },
  bonusPoints: { color: c.text, fontSize: 14, fontWeight: "900" },
  touchZones: { ...StyleSheet.absoluteFillObject, flexDirection: "row" },
  touchZone: { flex: 1 },
  prompt: { color: c.text, fontSize: 15, fontWeight: "900", textAlign: "center" },
  actions: { flexDirection: "row", gap: 8 },
  actionSpacer: { height: 58 },
  direction: { minHeight: 58, flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 18, borderWidth: 2, borderBottomWidth: 5, borderColor: c.text, backgroundColor: c.primary },
  directionText: { color: c.text, fontSize: 18, fontWeight: "900" },
  pressed: gameUI.press,
});
