import { LocalizedText as Text, formatMessage } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, ScrollView, StatusBar, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Stopwatch } from "../../GameArt";
import Action from "../../GameButton";
import { colors as c } from "../../theme";
import { GameHeader, MinReaction, runReaction, gameUI } from "../../GameChrome";

const format = (value) => (value / 100).toFixed(2);
const getError = (time, target) => Math.abs(time - target);
const getMood = (error) => error === 0 ? "perfect" : error <= 30 ? "close" : "miss";
const reactions = { perfect: "딱 맞았어요!", close: "아깝다!", miss: "이번엔 실패!" };
const confetti = [
  { left: "8%", top: "24%", rotate: "24deg" }, { left: "20%", top: "9%", rotate: "-18deg" },
  { left: "77%", top: "6%", rotate: "30deg" }, { left: "89%", top: "29%", rotate: "-30deg" },
  { left: "15%", top: "58%", rotate: "46deg" }, { left: "82%", top: "57%", rotate: "14deg" },
];

function play(player) {
  player.seekTo(0).then(() => player.play()).catch(() => {});
}

function Result({ times, target, battle, personalBest, outcome, size }) {
  const errors = times.map((time) => getError(time, target));
  const mood = getMood(battle ? Math.min(...errors) : errors[0]);
  const motion = useRef(new Animated.Value(0)).current;
  const title = personalBest ? "신기록!" : battle
    ? errors[0] === errors[1] ? "무승부!" : formatMessage`${errors[0] < errors[1] ? 1 : 2}P 승리!`
    : reactions[mood];

  useEffect(() => {
    const animation = Animated.timing(motion, { toValue: 1, duration: 360, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [motion]);

  return (
    <View style={styles.result}>
      <Animated.View style={[styles.resultArt, { transform: [
        { translateX: motion.interpolate({ inputRange: [0, .17, .34, .52, .7, 1], outputRange: mood === "miss" ? [0, -9, 8, -5, 3, 0] : [0, 0, 0, 0, 0, 0] }) },
        { scale: motion.interpolate({ inputRange: [0, .6, 1], outputRange: [.87, mood === "perfect" ? 1.08 : 1, 1] }) },
      ] }]}>
        <MinReaction size={size} outcome={outcome} />
        {mood === "perfect" && confetti.map(({ left, top, rotate }, index) => (
          <Animated.View key={left} style={[styles.confetti, {
            left, top, borderRadius: index % 2 ? 1 : 6,
            opacity: motion.interpolate({ inputRange: [0, .3, 1], outputRange: [0, 1, 1] }),
            transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [16, -5] }) }, { rotate }],
          }]} />
        ))}
      </Animated.View>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.note}>목표 {format(target)}초</Text>
      <Animated.View style={[styles.scoreboard, {
        opacity: motion, transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [15, 0] }) }],
      }]}>
        {times.map((time, index) => (
          <View key={index} style={styles.score}>
            <Text style={styles.note}>{battle ? `${index + 1}P · ${reactions[getMood(errors[index])]}` : "내 기록"}</Text>
            <Text style={styles.scoreValue}>{format(time)}초</Text>
            <Text style={styles.note}>오차 {format(errors[index])}초</Text>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

export default function TimingGame({ onExit }) {
  const { height, width } = useWindowDimensions();
  const artSize = Math.min(250, width - 48, height * .33);
  const [mode, setMode] = useState(null);
  const [target, setTarget] = useState(50);
  const [phase, setPhase] = useState("ready");
  const [times, setTimes] = useState([]);
  const [personalBest, setPersonalBest] = useState(false);
  const startTime = useRef(null);
  const bestSoloError = useRef(null);
  const pulse = useRef(new Animated.Value(1)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const startCue = useAudioPlayer(require("../../assets/audio/start.wav"));
  const success = useAudioPlayer(require("../../assets/audio/success.wav"));
  const near = useAudioPlayer(require("../../assets/audio/close.wav"));
  const failure = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const record = useAudioPlayer(require("../../assets/audio/record.wav"));
  const battle = mode === "battle";
  const running = phase === "running";
  useCompletedGameAd(phase === "result");
  const outcome = phase === "result" ? runReaction({
    record: personalBest,
    success: battle ? getError(times[0], target) !== getError(times[1], target) : times[0] === target,
    close: battle || getMood(getError(times[0], target)) === "close",
  }) : undefined;

  function newRound(nextMode) {
    play(tap);
    startTime.current = null;
    setMode(nextMode);
    setTarget(50 + Math.floor(Math.random() * 951));
    setTimes([]);
    setPersonalBest(false);
    setPhase("ready");
  }

  function start() {
    if (startTime.current !== null) return;
    startTime.current = performance.now();
    setPhase("running");
    play(startCue);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    pulse.setValue(0.84);
    Animated.spring(pulse, { toValue: 1, speed: 22, bounciness: 8, useNativeDriver: true }).start();
  }

  function finish() {
    if (startTime.current === null) return;
    const elapsed = Math.round((performance.now() - startTime.current) / 10);
    startTime.current = null;
    const nextTimes = [...times, elapsed];
    setTimes(nextTimes);
    if (battle && nextTimes.length === 1) {
      play(tap);
      setPhase("handoff");
      return;
    }
    setPhase("result");
    const error = Math.min(...nextTimes.map((time) => getError(time, target)));
    const mood = getMood(error);
    const improved = !battle && bestSoloError.current !== null && error < bestSoloError.current;
    if (!battle && (bestSoloError.current === null || improved)) bestSoloError.current = error;
    setPersonalBest(improved);
    play(improved ? record : mood === "perfect" ? success : mood === "close" ? near : failure);
    const feedback = Haptics.NotificationFeedbackType;
    Haptics.notificationAsync(mood === "perfect" ? feedback.Success : mood === "close" ? feedback.Warning : feedback.Error).catch(() => {});
  }

  function selectMode() {
    play(tap);
    setMode(null);
  }

  return (
    <SafeAreaView style={[styles.page, running && styles.activePage]}>
      <StatusBar barStyle={running ? "light-content" : "dark-content"} />
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        <GameHeader title="딱 10초" onExit={onExit} outcome={outcome} dark={running} />
        {mode === null ? (
          <>
            <View style={styles.stage}>
              <Stopwatch size={artSize} />
              <Text style={styles.title}>0.50–10.00초</Text>
              <Text style={styles.note}>목표만큼 시간이 흐르면 완료를 눌러요.</Text>
            </View>
            <View style={styles.actions}>
              <Action label="혼자 하기" onPress={() => newRound("solo")} />
              <Action label="1대1 배틀" onPress={() => newRound("battle")} secondary />
              <Text style={styles.note}>배틀은 한 휴대폰으로 번갈아 해요.</Text>
            </View>
          </>
        ) : phase === "result" ? (
          <>
            <Result times={times} target={target} battle={battle} personalBest={personalBest} outcome={outcome} size={artSize * .78} />
            <View style={styles.actions}>
              <Action label="다시 하기" onPress={() => newRound(mode)} />
              <Action label="모드 선택" onPress={selectMode} secondary />
            </View>
          </>
        ) : (
          <>
            <View style={styles.stage}>
              <Text accessibilityLiveRegion="polite" style={[styles.state, running && styles.activeState]}>
                {running ? (battle ? formatMessage`${times.length + 1}P 측정 중` : "측정 중") : phase === "handoff" ? "턴 교대" : battle ? formatMessage`${times.length + 1}P 차례` : "목표 시간"}
              </Text>
              <Animated.View style={{ transform: [{ scale: pulse }] }}>
                <Stopwatch size={artSize} />
              </Animated.View>
              {phase === "handoff"
                ? <Text style={styles.handoff}>2P에게 휴대폰을 건네주세요</Text>
                : <Text style={[styles.target, running && styles.activeText]}>{format(target)}<Text style={styles.unit}>초</Text></Text>}
            </View>
            <View style={styles.actions}>
              {phase === "ready" && <Action label="시작" onPress={start} />}
              {running && <Action label="완료" onPress={finish} dark />}
              {phase === "handoff" && <Action label="2P 준비" onPress={() => { play(tap); setPhase("ready"); }} />}
              {running ? <View style={styles.actionSpacer} /> : <Action label="모드 선택" onPress={selectMode} secondary />}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  activePage: { backgroundColor: c.text },
  content: { flexGrow: 1, width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 24, paddingTop: 8, paddingBottom: 18 },
  stage: { flex: 1, minHeight: 290, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 8 },
  title: { color: c.text, fontSize: 35, fontWeight: "900", letterSpacing: -1.6, textAlign: "center" },
  note: { color: c.muted, textAlign: "center", fontSize: 13, fontWeight: "700" },
  target: { color: c.text, fontSize: 66, letterSpacing: -3, fontWeight: "900", fontVariant: ["tabular-nums"] },
  unit: { fontSize: 24, letterSpacing: 0 },
  activeText: { color: c.background },
  state: { color: c.muted, fontSize: 15, fontWeight: "900" },
  activeState: { color: c.primary, fontSize: 20 },
  handoff: { color: c.text, fontSize: 21, textAlign: "center", fontWeight: "900" },
  actions: { gap: 9, paddingTop: 12 },
  actionSpacer: { height: 58 },
  result: { flex: 1, alignItems: "center", justifyContent: "center", gap: 5 },
  resultArt: { alignItems: "center" },
  confetti: { position: "absolute", width: 9, height: 10, backgroundColor: c.primary, borderWidth: 1, borderColor: c.muted },
  scoreboard: { ...gameUI.hud, width: "100%", flexDirection: "row", gap: 10, marginTop: 13, paddingVertical: 12 },
  score: { flex: 1, alignItems: "center", gap: 3 },
  scoreValue: { color: c.text, fontSize: 28, fontWeight: "900", fontVariant: ["tabular-nums"] },
});
