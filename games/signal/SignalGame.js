import { LocalizedText as Text, formatMessage } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import GameButton from "../../GameButton";
import { colors as c } from "../../theme";
import { GameHeader, MinReaction, runReaction, gameUI } from "../../GameChrome";

const recordKey = "signal-game.best-success-average";
const green = c.green;
const attempts = 5;
const responseWindow = (index) => 1100 - index * 65;
const average = (times) => times.reduce((sum, time) => sum + time, 0) / times.length;
const format = (time) => `${time.toFixed(1)} ms`;

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

export default function SignalGame({ onExit }) {
  const { width, height } = useWindowDimensions();
  const signalSize = Math.min(width - 70, Math.max(175, height - 280), 270);
  const [mode, setMode] = useState(null);
  const [phase, setPhase] = useState("menu");
  const [times, setTimes] = useState([]);
  const [results, setResults] = useState([]);
  const [best, setBest] = useState(undefined);
  const [last, setLast] = useState(null);
  const [record, setRecord] = useState(false);
  const phaseNow = useRef("menu");
  const unlockedAt = useRef(0);
  const timers = useRef({ signal: null, fake: null });
  const bounce = useRef(new Animated.Value(0)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const success = useAudioPlayer(require("../../assets/audio/close.wav"));
  const miss = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const recordSound = useAudioPlayer(require("../../assets/audio/record.wav"));
  const onTimeout = useRef(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(recordKey).then((raw) => {
      const value = Number(raw);
      if (active) setBest(Number.isFinite(value) && value > 0 && value <= responseWindow(0) ? value : null);
    }).catch(() => { if (active) setBest(null); });
    return () => {
      active = false;
      clearTimeout(timers.current.signal);
      clearTimeout(timers.current.fake);
      bounce.stopAnimation();
    };
  }, [bounce]);

  function changePhase(next) {
    phaseNow.current = next;
    setPhase(next);
  }

  function clearTimers() {
    clearTimeout(timers.current.signal);
    clearTimeout(timers.current.fake);
  }

  function pulse(failed = false) {
    bounce.stopAnimation();
    bounce.setValue(failed ? -1 : 1);
    Animated.spring(bounce, { toValue: 0, speed: 28, bounciness: 8, useNativeDriver: true }).start();
  }

  function prepare(nextMode) {
    clearTimers();
    setMode(nextMode);
    setTimes([]);
    setResults([]);
    setRecord(false);
    setLast(null);
    play(tap);
    changePhase(nextMode ? "ready" : "menu");
  }

  function awaitSignal(index) {
    changePhase("wait");
    const delay = 850 + Math.floor(Math.random() * 2350);
    if (index >= 2 && delay > 1250 && Math.random() < .48) {
      const fakeDelay = 380 + Math.floor(Math.random() * (delay - 840));
      timers.current.fake = setTimeout(() => { if (phaseNow.current === "wait") pulse(); }, fakeDelay);
    }
    timers.current.signal = setTimeout(() => {
      unlockedAt.current = performance.now();
      changePhase("go");
      timers.current.signal = setTimeout(() => onTimeout.current(), responseWindow(index));
    }, delay);
  }

  function startTurn() {
    if (best === undefined || !["ready", "handoff"].includes(phaseNow.current)) return;
    clearTimers();
    setTimes([]);
    setLast(null);
    setRecord(false);
    play(tap);
    awaitSignal(0);
  }

  function resolve(kind, milliseconds) {
    if (phaseNow.current !== "wait" && phaseNow.current !== "go") return;
    clearTimers();
    const updated = kind === "hit" ? [...times, milliseconds] : times;
    if (kind === "hit") setTimes(updated);
    setLast(kind);
    changePhase("feedback");
    pulse(kind !== "hit");
    if (kind === "hit") {
      play(success);
      Haptics.selectionAsync().catch(() => {});
    } else {
      play(miss);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
    timers.current.signal = setTimeout(() => {
      if (updated.length < attempts) {
        awaitSignal(updated.length);
        return;
      }
      const mean = average(updated);
      const improved = mode === "solo" && (best === null || mean < best);
      if (improved) {
        setBest(mean);
        setRecord(true);
        AsyncStorage.setItem(recordKey, String(mean)).catch(() => {});
        play(recordSound);
      }
      setResults([...results, updated]);
      changePhase(mode === "battle" && results.length === 0 ? "handoff" : "done");
    }, 650);
  }

  onTimeout.current = () => resolve("late");

  function hit() {
    if (phaseNow.current === "wait") {
      resolve("early");
      return;
    }
    if (phaseNow.current !== "go") return;
    const elapsed = performance.now() - unlockedAt.current;
    if (elapsed >= responseWindow(times.length)) resolve("late");
    else resolve("hit", Math.max(1, Math.round(elapsed)));
  }

  const go = phase === "go";
  const feedback = phase === "feedback";
  const available = phase === "wait" || go;
  const battle = mode === "battle";
  const showResult = phase === "done" || phase === "handoff";
  useCompletedGameAd(phase === "done");
  const currentPlayer = results.length + 1;
  const label = go ? "지금!" : phase === "wait" ? "멈춰" : feedback ? (last === "hit" ? `${times.at(-1)} ms` : "다시!") : "빨간불";
  const prompt = go ? "지금 눌러요!" : phase === "wait" ? "초록불을 기다려요"
    : feedback ? last === "hit" ? "성공!" : last === "early" ? "너무 일찍 눌렀어요!" : "너무 늦었어요!"
      : "초록불에만 눌러요";
  const winner = results.length === 2 ? average(results[0]) - average(results[1]) : 0;
  const finishAverage = results.length ? average(results.at(-1)) : null;
  const outcome = runReaction({
    record,
    success: battle && phase === "done" ? winner !== 0 : finishAverage !== null && finishAverage <= 300,
    close: (battle && phase === "done") || (finishAverage !== null && finishAverage <= (best ?? 450) * 1.25),
  });

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} bounces={false} scrollEnabled={phase === "done"}>
        <GameHeader title="누르지 마!" onExit={onExit}
          outcome={showResult ? outcome : feedback ? (last === "hit" ? "success" : "fail") : undefined} />
        {showResult ? (
          <View style={styles.stage}>
            <MinReaction outcome={outcome} size={phase === "handoff" ? 104 : 136} />
            <Text accessibilityRole="header" style={styles.prompt}>
              {phase === "handoff" ? "2P에게 휴대폰을 건네주세요"
                : battle ? winner === 0 ? "무승부!" : formatMessage`${winner < 0 ? 1 : 2}P 승리!`
                  : record ? "평균 신기록!" : "5회 도전 완료"}
            </Text>
            {results.map((samples, index) => (
              <View key={index} style={styles.result}>
                <Text style={styles.caption}>{battle ? formatMessage`${index + 1}P 평균` : "내 평균"}</Text>
                <Text style={styles.mean}>{format(average(samples))}</Text>
                <Text style={styles.caption}>{samples.map((time) => `${time}ms`).join(" · ")}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.stage}>
            <View style={styles.hud}>
              <Text style={styles.caption}>{battle ? `${currentPlayer}P · ` : ""}<Text style={styles.value}>{Math.min(attempts, times.length + (feedback && last === "hit" ? 0 : 1))}</Text> / {attempts}회</Text>
              {!battle && <Text style={styles.caption}>최고 평균 {best == null ? "–" : format(best)}</Text>}
            </View>
            <Animated.View style={{ transform: [
              { scale: bounce.interpolate({ inputRange: [-1, 0, 1], outputRange: [1, 1, .93] }) },
              { translateX: bounce.interpolate({ inputRange: [-1, -.75, -.5, -.25, 0, 1], outputRange: [-8, 7, -5, 2, 0, 0] }) },
            ] }}>
              <Pressable accessibilityRole="button" accessibilityLabel={formatMessage`신호 버튼, ${label}`}
                disabled={!available} onPressIn={Platform.OS === "web" ? undefined : hit}
                onPress={Platform.OS === "web" ? hit : undefined}
                style={({ pressed }) => [styles.signal, { width: signalSize, height: signalSize, borderRadius: signalSize / 2 },
                  (go || (feedback && last === "hit")) && styles.go, pressed && styles.pressed]}>
                <Text style={styles.signalLabel}>{label}</Text>
                {feedback && <View pointerEvents="none" style={styles.reactionBadge}>
                  <MinReaction size={74} outcome={last === "hit" ? "success" : "fail"} />
                </View>}
              </Pressable>
            </Animated.View>
            <Text accessibilityLiveRegion="polite" style={styles.prompt}>{prompt}</Text>
            <Text style={styles.caption}>{feedback && last !== "hit" ? "같은 회차에 다시 도전해요." : "성공한 5번의 평균 반응 시간으로 겨뤄요."}</Text>
          </View>
        )}
        {phase === "menu" ? (
          <View style={styles.actions}>
            <GameButton label="혼자 하기" onPress={() => prepare("solo")} />
            <GameButton label="1대1 배틀" onPress={() => prepare("battle")} secondary />
          </View>
        ) : phase === "ready" || phase === "handoff" ? (
          <GameButton label={phase === "handoff" ? "2P 시작" : battle ? "1P 시작" : "시작"} onPress={startTurn} />
        ) : phase === "done" ? (
          <View style={styles.actions}>
            <GameButton label="다시 하기" onPress={() => prepare(mode)} />
            <GameButton label="모드 선택" onPress={() => prepare(null)} secondary />
          </View>
        ) : <View style={styles.spacerBottom} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 10, gap: 10 },
  spacerBottom: { height: 58 },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, paddingVertical: 12 },
  hud: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", width: "100%", maxWidth: 290, alignItems: "center" },
  caption: { ...gameUI.caption, textAlign: "center" },
  value: { ...gameUI.number, fontSize: 23 },
  signal: { alignItems: "center", justifyContent: "center", backgroundColor: c.red, borderWidth: 5, borderBottomWidth: 12, borderColor: c.text },
  go: { backgroundColor: green },
  signalLabel: { color: c.text, fontSize: 39, fontWeight: "900", fontVariant: ["tabular-nums"] },
  prompt: { color: c.text, fontSize: 25, fontWeight: "900", textAlign: "center" },
  pressed: gameUI.press,
  actions: { gap: 8 },
  reactionBadge: { position: "absolute", right: -10, bottom: -8 },
  result: { width: "100%", maxWidth: 330, backgroundColor: c.surface, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 15, alignItems: "center", gap: 4 },
  mean: { color: c.text, fontSize: 33, fontWeight: "900", fontVariant: ["tabular-nums"] },
});
