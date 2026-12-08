import { LocalizedText as Text, formatMessage, LocalizedAnimatedText } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import GameButton from "../../GameButton";
import { GameIcon } from "../../GameArt";
import { colors as c } from "../../theme";
import { GameHeader, MinReaction, runReaction, gameUI } from "../../GameChrome";

const recordKey = "memory-game.best";

function createPuzzle(score) {
  const columns = Math.min(5, 3 + Math.floor(score / 4));
  const count = Math.min(10, 3 + Math.floor(score / 2));
  const showFor = Math.max(900, 2500 - score * 95);
  const positions = Array.from({ length: columns ** 2 }, (_, index) => index);
  for (let index = 0; index < count; index++) {
    const random = index + Math.floor(Math.random() * (positions.length - index));
    [positions[index], positions[random]] = [positions[random], positions[index]];
  }
  const inputFor = 3000 + count * 500;
  return { columns, order: positions.slice(0, count), showFor, inputFor, reverse: (score + 1) % 5 === 0 };
}

function expectedNumber(puzzle, step) {
  return puzzle.reverse ? puzzle.order.length - step : step + 1;
}

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

export default function MemoryGame({ onExit }) {
  const { width } = useWindowDimensions();
  const boardSize = Math.min(width - 40, 350);
  const [phase, setPhase] = useState("ready");
  const [puzzle, setPuzzle] = useState(null);
  const [best, setBest] = useState(null);
  const [score, setScore] = useState(0);
  const [step, setStep] = useState(0);
  const [wrong, setWrong] = useState(null);
  const [timedOut, setTimedOut] = useState(false);
  const [remaining, setRemaining] = useState(0);
  const [record, setRecord] = useState(false);
  const liveStep = useRef(0);
  const locked = useRef(true);
  const inputDeadline = useRef(null);
  const motion = useRef(new Animated.Value(0)).current;
  const countdown = useRef(new Animated.Value(1)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const success = useAudioPlayer(require("../../assets/audio/success.wav"));
  const miss = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const recordSound = useAudioPlayer(require("../../assets/audio/record.wav"));

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(recordKey).then((value) => {
      const stored = Number(value);
      if (active) setBest(Number.isSafeInteger(stored) && stored > 0 ? stored : 0);
    }).catch(() => { if (active) setBest(0); });
    return () => {
      active = false;
      motion.stopAnimation();
    };
  }, [motion]);

  useEffect(() => {
    if (phase !== "show") return;
    countdown.setValue(1);
    const animation = Animated.timing(countdown, { toValue: 0, duration: puzzle.showFor, useNativeDriver: false });
    animation.start();
    const timer = setTimeout(() => {
      inputDeadline.current = performance.now() + puzzle.inputFor;
      setRemaining(puzzle.inputFor);
      locked.current = false;
      setPhase("input");
    }, puzzle.showFor);
    return () => {
      clearTimeout(timer);
      animation.stop();
    };
  }, [countdown, phase, puzzle]);

  const expire = useRef(null);
  expire.current = () => fail(null, true);
  useEffect(() => {
    if (phase !== "input") return;
    const timer = setInterval(() => {
      if (inputDeadline.current === null) return;
      const left = Math.max(0, inputDeadline.current - performance.now());
      setRemaining(left);
      if (left === 0) expire.current();
    }, 60);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "clear") return;
    const timer = setTimeout(() => showPuzzle(score), 650);
    return () => clearTimeout(timer);
  }, [phase, score]);

  function showPuzzle(nextScore) {
    const nextPuzzle = createPuzzle(nextScore);
    locked.current = true;
    inputDeadline.current = null;
    liveStep.current = 0;
    setStep(0);
    setWrong(null);
    setTimedOut(false);
    setPuzzle(nextPuzzle);
    setPhase("show");
  }

  function start() {
    if (best === null) return;
    play(tap);
    setScore(0);
    setRecord(false);
    showPuzzle(0);
  }

  function animateResult() {
    motion.setValue(0);
    Animated.timing(motion, { toValue: 1, duration: 280, useNativeDriver: true }).start();
  }

  function fail(index, timeout = false) {
    if (locked.current) return;
    locked.current = true;
    inputDeadline.current = null;
    setWrong(index);
    setTimedOut(timeout);
    setPhase("done");
    animateResult();
    const improved = score > best;
    setRecord(improved);
    if (improved) {
      setBest(score);
      AsyncStorage.setItem(recordKey, String(score)).catch(() => {});
    }
    play(improved ? recordSound : miss);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }

  function pick(index) {
    if (locked.current || phase !== "input" || inputDeadline.current === null) return;
    if (performance.now() >= inputDeadline.current) {
      fail(null, true);
      return;
    }
    if (index !== puzzle.order[expectedNumber(puzzle, liveStep.current) - 1]) {
      fail(index);
      return;
    }
    const next = ++liveStep.current;
    setStep(next);
    if (next === puzzle.order.length) {
      locked.current = true;
      inputDeadline.current = null;
      setScore(score + 1);
      setPhase("clear");
      animateResult();
      play(success);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      play(tap);
      Haptics.selectionAsync().catch(() => {});
    }
  }

  const gap = puzzle?.columns === 5 ? 6 : 8;
  const tileSize = puzzle ? (boardSize - gap * (puzzle.columns - 1)) / puzzle.columns : 0;
  const done = phase === "done";
  useCompletedGameAd(done);
  const reveal = phase === "show" || phase === "clear" || done;
  const nextNumber = puzzle ? expectedNumber(puzzle, step) : 1;
  const outcome = runReaction({ record: done && record, success: phase === "clear", close: score > 0 && score >= best * .75 });
  const prompt = {
    show: "숫자의 위치를 기억해요",
    input: puzzle?.reverse ? "이번엔 거꾸로!" : formatMessage`${nextNumber}번 칸을 찾아요`,
    clear: "기억했어요! +1",
    done: record ? "신기록!" : timedOut ? "시간 초과!" : "순서가 달라요!",
  };

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        <GameHeader title="기억나?" onExit={onExit} outcome={done || phase === "clear" ? outcome : undefined} />
        {phase === "ready" ? (
          <>
            <View style={styles.stage}>
              <View style={styles.introArt}><GameIcon kind="memory" size={98} /></View>
              <Text style={styles.headline}>숫자가 있던 자리, 기억나?</Text>
              <Text style={styles.caption}>숫자가 사라지면 1번부터 순서대로 눌러요.</Text>
              <Text style={styles.caption}>최고 기록 {best ?? "–"}개</Text>
            </View>
            <GameButton label="시작" onPress={start} />
          </>
        ) : (
          <>
            <View style={styles.stage}>
              <View style={styles.hud}>
                <Text style={styles.caption}>성공 <Text style={styles.hudValue}>{score}</Text>개</Text>
                {phase === "input" && <Text style={styles.caption}>남은 시간 <Text style={styles.hudValue}>{(remaining / 1000).toFixed(1)}</Text>초</Text>}
                <Text style={styles.caption}>최고 <Text style={styles.hudValue}>{best ?? "–"}</Text>개</Text>
              </View>
              <View style={styles.track}>
                {phase === "show" && <Animated.View style={[styles.bar, {
                  width: countdown.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
                }]} />}
                {phase === "input" && <View style={[styles.bar, styles.inputBar, {
                  width: `${100 * remaining / puzzle.inputFor}%`,
                }]} />}
              </View>
              <LocalizedAnimatedText accessibilityLiveRegion="polite" style={[styles.headline, phase === "clear" && {
                transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }],
              }]}>{prompt[phase]}</LocalizedAnimatedText>
              {(done || phase === "clear") && <MinReaction size={done ? 86 : 66}
                outcome={outcome} />}
              <Animated.View style={[styles.board, { width: boardSize, gap }, done && {
                transform: [{ translateX: motion.interpolate({ inputRange: [0, .2, .4, .65, 1], outputRange: [0, -7, 6, -4, 0] }) }],
              }]}>
                {Array.from({ length: puzzle.columns }, (_, row) => (
                  <View key={row} style={[styles.row, { gap }]}>
                    {Array.from({ length: puzzle.columns }, (_, column) => {
                      const index = row * puzzle.columns + column;
                      const orderIndex = puzzle.order.indexOf(index);
                      const picked = orderIndex >= 0 && (puzzle.reverse
                        ? orderIndex >= puzzle.order.length - step
                        : orderIndex < step);
                      const showingNumber = orderIndex >= 0 && (reveal || picked);
                      const expected = done && orderIndex + 1 === nextNumber;
                      return (
                        <Pressable key={column} accessibilityRole="button"
                          accessibilityLabel={formatMessage`${row + 1}행 ${column + 1}열${showingNumber ? formatMessage`, ${orderIndex + 1}번` : ""}`}
                          disabled={phase !== "input" || picked} onPress={() => pick(index)}
                          style={({ pressed }) => [styles.tile, { width: tileSize, height: tileSize },
                            showingNumber && styles.numbered, picked && styles.picked, expected && styles.expected,
                            index === wrong && styles.wrong, pressed && styles.pressed]}>
                          {index === wrong
                            ? <Text style={[styles.number, styles.wrongText]}>×</Text>
                            : showingNumber && <Text style={[styles.number, { fontSize: Math.min(31, tileSize * .46) }]}>{orderIndex + 1}</Text>}
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </Animated.View>
              <Text style={styles.caption}>
                {done ? formatMessage`${timedOut && record ? "시간 초과! " : ""}테두리가 있는 칸이 ${nextNumber}번이에요.`
                  : phase === "input" && puzzle.reverse ? formatMessage`${nextNumber}번 칸을 찾아요`
                    : formatMessage`${puzzle.order.length}개의 숫자`}
              </Text>
            </View>
            {done && <GameButton label="다시 하기" onPress={start} />}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 490, alignSelf: "center", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 10 },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 16, gap: 13 },
  introArt: { width: 138, height: 138, borderRadius: 35, alignItems: "center", justifyContent: "center", backgroundColor: c.surface },
  headline: { color: c.text, fontSize: 23, fontWeight: "900", textAlign: "center" },
  caption: { ...gameUI.caption, textAlign: "center" },
  hud: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", alignItems: "center", width: "100%", maxWidth: 350 },
  hudValue: { ...gameUI.number, fontSize: 23 },
  track: { ...gameUI.track, width: "100%", maxWidth: 350 },
  bar: { height: 6, borderRadius: 5, backgroundColor: c.primary },
  inputBar: { backgroundColor: c.muted },
  board: { alignSelf: "center" },
  row: { flexDirection: "row" },
  tile: { borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: c.surface },
  numbered: { backgroundColor: c.primary },
  picked: { backgroundColor: c.secondary },
  expected: { borderWidth: 3, borderColor: c.text },
  wrong: { backgroundColor: c.text },
  number: { color: c.text, fontSize: 27, fontWeight: "900", fontVariant: ["tabular-nums"] },
  wrongText: { color: c.background },
  pressed: gameUI.press,
});
