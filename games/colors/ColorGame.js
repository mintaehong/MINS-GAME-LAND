import { LocalizedText as Text, formatMessage, LocalizedAnimatedText } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import GameButton from "../../GameButton";
import { colors as c } from "../../theme";
import { GameHeader, MinReaction, runReaction, gameUI } from "../../GameChrome";

const recordKey = "color-game.best";
const timeKey = "color-game.best-time-30";
const total = 30;
const hues = [0, 28, 55, 91, 122, 151, 178, 207, 230, 265, 300, 332];
const formatTime = (milliseconds) => formatMessage`${(milliseconds / 1000).toFixed(2)}초`;

function battleResult(first, second) {
  const difference = first.score === total && second.score === total
    ? second.time - first.time
    : first.score - second.score;
  return difference === 0 ? "무승부!" : formatMessage`${difference > 0 ? 1 : 2}P 승리!`;
}

function createRound(score, previousRound, random = Math.random) {
  const columns = Math.min(6, 3 + Math.floor(score / 4));
  const availableHues = previousRound?.shadeStreak >= 2
    ? hues.filter((hue) => hue !== previousRound.hue)
    : hues;
  const hue = availableHues[Math.floor(random() * availableHues.length)];
  const shadeStreak = hue === previousRound?.hue ? previousRound.shadeStreak + 1 : 1;
  const saturation = 48 + Math.floor(random() * 29);
  const lightness = 53 + Math.floor(random() * 16);
  const contrast = Math.max(3.5, 19 * Math.pow(.9, score));
  const offset = random() < .5 ? -contrast : contrast;
  return {
    columns, hue, shadeStreak,
    base: `hsl(${hue}, ${saturation}%, ${lightness}%)`,
    different: `hsl(${hue}, ${saturation}%, ${(lightness + offset).toFixed(2)}%)`,
    answer: Math.floor(random() * columns ** 2),
  };
}

function createDeck() {
  const rounds = [];
  for (let index = 0; index < total; index++) {
    rounds.push(createRound(index, rounds[index - 1]));
  }
  return rounds;
}

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

export default function ColorGame({ onExit }) {
  const { width } = useWindowDimensions();
  const boardSize = Math.min(width - 40, 350);
  const [mode, setMode] = useState(null);
  const [deck, setDeck] = useState([]);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(null);
  const [bestTime, setBestTime] = useState(null);
  const [picked, setPicked] = useState(null);
  const [finished, setFinished] = useState(false);
  const [record, setRecord] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [results, setResults] = useState([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [running, setRunning] = useState(false);
  const startedAt = useRef(null);
  const locked = useRef(false);
  const next = useRef(null);
  const motion = useRef(new Animated.Value(0)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const wrongSound = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const recordSound = useAudioPlayer(require("../../assets/audio/record.wav"));
  const success = useAudioPlayer(require("../../assets/audio/success.wav"));
  const round = deck[roundIndex];
  const battle = mode === "battle";

  useEffect(() => {
    let active = true;
    AsyncStorage.multiGet([recordKey, timeKey]).then((entries) => {
      const stored = Number(entries[0][1]);
      const storedTime = Number(entries[1][1]);
      if (active) setBest(Number.isSafeInteger(stored) && stored > 0 ? Math.min(total, stored) : 0);
      if (active && Number.isSafeInteger(storedTime) && storedTime > 0) setBestTime(storedTime);
    }).catch(() => { if (active) setBest(0); });
    return () => {
      active = false;
      clearTimeout(next.current);
      motion.stopAnimation();
    };
  }, [motion]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (startedAt.current !== null) setElapsed(performance.now() - startedAt.current);
    }, 50);
    return () => clearInterval(timer);
  }, [running]);

  function animate() {
    motion.setValue(0);
    Animated.timing(motion, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }

  function finish(finalScore) {
    const time = Math.round((performance.now() - startedAt.current) / 10) * 10;
    startedAt.current = null;
    const completed = finalScore === total;
    const improved = completed ? bestTime === null || time < bestTime : finalScore > best;
    setElapsed(time);
    setRunning(false);
    setResults([...results, { score: finalScore, time }]);
    setRecord(improved);
    setFinished(true);
    play(improved ? recordSound : completed ? success : wrongSound);
    const feedback = Haptics.NotificationFeedbackType;
    Haptics.notificationAsync(completed ? feedback.Success : feedback.Error).catch(() => {});
    if (finalScore > best) {
      setBest(finalScore);
      AsyncStorage.setItem(recordKey, String(finalScore)).catch(() => {});
    }
    if (completed && (bestTime === null || time < bestTime)) {
      setBestTime(time);
      AsyncStorage.setItem(timeKey, String(time)).catch(() => {});
    }
  }

  function choose(index) {
    if (locked.current || startedAt.current === null) return;
    locked.current = true;
    setPicked(index);
    animate();
    if (index === round.answer) {
      const updated = score + 1;
      setScore(updated);
      if (updated === total) {
        finish(updated);
        return;
      }
      play(tap);
      Haptics.selectionAsync().catch(() => {});
      next.current = setTimeout(() => {
        setRoundIndex(updated);
        setPicked(null);
        locked.current = false;
      }, 180);
      return;
    }
    finish(score);
  }

  function prepare(nextMode, handoff = false) {
    play(tap);
    setMode(nextMode);
    if (!handoff) {
      setDeck(nextMode ? createDeck() : []);
      setResults([]);
    }
    setRoundIndex(0);
    setScore(0);
    setPicked(null);
    setRecord(false);
    setFinished(false);
    setElapsed(0);
    motion.setValue(0);
    locked.current = false;
  }

  function start() {
    if (best === null || startedAt.current !== null) return;
    startedAt.current = performance.now();
    setRunning(true);
    play(tap);
  }

  const matchFinished = battle && results.length === 2;
  useCompletedGameAd(battle ? matchFinished : finished);
  const showBoard = running || finished;
  const wrongAnswer = finished && score < total;
  const outcome = runReaction({
    record: !battle && record,
    success: matchFinished ? battleResult(...results) !== "무승부!" : score === total,
    close: matchFinished || score >= 24,
  });
  const gap = round?.columns > 4 ? 5 : 8;
  const tileSize = round ? (boardSize - gap * (round.columns - 1)) / round.columns : 0;

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        <GameHeader title="너만 색이 달라" onExit={onExit} outcome={finished ? outcome : undefined} />

        {!mode || !showBoard ? (
          <>
            <View style={styles.stage}>
              <View pointerEvents="none" accessibilityElementsHidden style={styles.colorSample}>
                {[0, 1].map((row) => <View key={row} style={styles.sampleRow}>
                  {[0, 1].map((column) => <View key={column} style={[
                    styles.sampleTile, row === 0 && column === 1 && styles.sampleOdd,
                  ]} />)}
                </View>)}
              </View>
              <Text style={styles.prompt}>{!mode ? "30문제 도전" : battle ? formatMessage`${results.length + 1}P 차례` : "30문제 도전"}</Text>
              <Text style={styles.caption}>{!mode ? "색이 다른 칸을 찾아요" : "시작을 누르면 시간이 흘러요."}</Text>
              {!mode && <Text style={styles.caption}>최고 {best ?? "–"}개{bestTime !== null ? formatMessage` · 최단 ${formatTime(bestTime)}` : ""}</Text>}
            </View>
            <View style={styles.actions}>
              {!mode ? (
                <>
                  <GameButton label="혼자 하기" onPress={() => prepare("solo")} />
                  <GameButton label="1대1 배틀" onPress={() => prepare("battle")} secondary />
                </>
              ) : <GameButton label="시작" onPress={start} />}
            </View>
          </>
        ) : (
        <>
        <View style={styles.stage}>
          <View style={styles.scores}>
            <View style={styles.score}>
              <Text style={styles.caption}>점수</Text>
              <LocalizedAnimatedText accessibilityLiveRegion="polite" style={[styles.number, {
                transform: [{ translateY: picked !== null && !finished
                  ? motion.interpolate({ inputRange: [0, .4, 1], outputRange: [0, -8, 0] }) : 0 }],
              }]}>{score}/{total}</LocalizedAnimatedText>
            </View>
            <View style={styles.score}>
              <Text style={styles.caption}>시간</Text>
              <Text style={styles.number}>{formatTime(elapsed)}</Text>
            </View>
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.prompt}>
            {matchFinished ? battleResult(...results) : finished
              ? battle ? (wrongAnswer ? "1P 도전 종료" : "1P 완주!")
                : record ? "신기록!" : wrongAnswer ? "틀렸어요!" : "30문제 완주!"
              : battle ? formatMessage`${results.length + 1}P · 색이 다른 칸을 찾아요` : "색이 다른 칸을 찾아요"}
          </Text>
          {finished && <MinReaction outcome={outcome} size={wrongAnswer && !battle ? 82 : 123} />}
          {(!finished || !battle) && score < total && (
          <Animated.View style={[styles.board, { width: boardSize, gap, transform: [{
            translateX: finished ? motion.interpolate({ inputRange: [0, .2, .4, .65, 1], outputRange: [0, -8, 7, -4, 0] }) : 0,
          }] }]}>
            {Array.from({ length: round.columns }, (_, row) => (
              <View key={row} style={[styles.row, { gap }]}>
                {Array.from({ length: round.columns }, (_, column) => {
                  const index = row * round.columns + column;
                  const correct = index === round.answer;
                  const selected = index === picked;
                  return (
                    <Pressable key={column} accessibilityRole="button"
                      accessibilityLabel={formatMessage`${row + 1}행 ${column + 1}열`}
                      disabled={finished || picked !== null || best === null} onPress={() => choose(index)}
                      style={({ pressed }) => [styles.tile, {
                        width: tileSize, height: tileSize,
                        backgroundColor: correct ? round.different : round.base,
                      }, (selected || (wrongAnswer && correct)) && styles.marked, pressed && styles.pressed]}>
                      {selected && <Text style={styles.mark}>{correct ? "✓" : "×"}</Text>}
                      {wrongAnswer && correct && <Text style={styles.mark}>✓</Text>}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </Animated.View>
          )}
          {wrongAnswer && !battle && <Text style={styles.caption}>✓ 표시가 정답이에요.</Text>}
          {matchFinished && results.map((result, index) => (
            <Text key={index} style={styles.caption}>
              {index + 1}P · {result.score}/{total}{result.score === total ? ` · ${formatTime(result.time)}` : ""}
            </Text>
          ))}
        </View>
        {finished && (
          <View style={styles.actions}>
            {battle && !matchFinished
              ? <GameButton label="2P에게 넘기기" onPress={() => prepare(mode, true)} />
              : <GameButton label="다시 하기" onPress={() => prepare(mode)} />}
            <GameButton label="모드 선택" onPress={() => prepare(null)} secondary />
          </View>
        )}
        </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 20, paddingTop: 8, paddingBottom: 18 },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 18, gap: 14 },
  colorSample: { backgroundColor: c.purpleLight, borderRadius: 25, borderWidth: 2, borderBottomWidth: 5, borderColor: c.text, padding: 16, gap: 7, transform: [{ rotate: "-7deg" }], marginBottom: 10 },
  sampleRow: { flexDirection: "row", gap: 7 },
  sampleTile: { width: 49, height: 49, backgroundColor: c.sky, borderWidth: 2, borderColor: c.text, borderRadius: 12 },
  sampleOdd: { backgroundColor: "#66A7EB" },
  actions: { gap: 9 },
  scores: { ...gameUI.hud, flexDirection: "row", justifyContent: "center", width: "100%", maxWidth: 350, gap: 30 },
  score: { minWidth: 90, alignItems: "center" },
  caption: { ...gameUI.caption },
  number: { ...gameUI.number, fontSize: 34 },
  prompt: { color: c.text, fontWeight: "900", fontSize: 19 },
  board: { alignSelf: "center" },
  row: { flexDirection: "row" },
  tile: { borderRadius: 9, alignItems: "center", justifyContent: "center" },
  marked: { borderWidth: 2, borderColor: c.text },
  mark: { color: c.text, fontSize: 25, fontWeight: "900" },
  pressed: gameUI.press,
});
