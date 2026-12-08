import { LocalizedText as Text, translate, LocalizedAnimatedText, formatMessage } from "../../localization";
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

const recordKey = "match-circle.best-run";
const startingSize = .1;
const startingLives = 3;
const passingScore = 95;
const comboScore = 97;
const randomTarget = (round) => Math.max(.27, .42 - (round - 1) * .012) + Math.random() * .33;
const sizeAt = (milliseconds, round) => Math.min(.95, startingSize + milliseconds * (.00075 + Math.min(round - 1, 18) * .000038));
const matchScore = (size, target) => Math.max(0, Math.round(100 * (1 - Math.abs(size - target) / target)));

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

export default function MatchGame({ onExit }) {
  const { width, height } = useWindowDimensions();
  const board = Math.min(width - 36, Math.max(220, height - 250), 370);
  const [round, setRound] = useState(1);
  const [target, setTarget] = useState(() => randomTarget(1));
  const [size, setSize] = useState(startingSize);
  const [score, setScore] = useState(null);
  const [best, setBest] = useState(null);
  const [newBest, setNewBest] = useState(false);
  const [total, setTotal] = useState(0);
  const [combo, setCombo] = useState(0);
  const [earned, setEarned] = useState(0);
  const [lives, setLives] = useState(startingLives);
  const [holding, setHolding] = useState(false);
  const started = useRef(null);
  const raf = useRef(null);
  const resultMotion = useRef(new Animated.Value(0)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const success = useAudioPlayer(require("../../assets/audio/success.wav"));
  const close = useAudioPlayer(require("../../assets/audio/close.wav"));
  const miss = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const record = useAudioPlayer(require("../../assets/audio/record.wav"));

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(recordKey).then((value) => {
      const stored = Number(value);
      if (active) setBest(Number.isSafeInteger(stored) && stored > 0 ? stored : 0);
    }).catch(() => { if (active) setBest(0); });
    return () => {
      active = false;
      cancelAnimationFrame(raf.current);
      resultMotion.stopAnimation();
    };
  }, [resultMotion]);

  useEffect(() => {
    if (score === null || lives === 0) return;
    const timer = setTimeout(() => {
      const nextRound = round + 1;
      setRound(nextRound);
      setTarget(randomTarget(nextRound));
      setSize(startingSize);
      setScore(null);
    }, 650);
    return () => clearTimeout(timer);
  }, [score, lives, round]);

  function begin() {
    if (started.current !== null || score !== null || best === null) return;
    started.current = performance.now();
    setHolding(true);
    play(tap);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    function grow() {
      if (started.current === null) return;
      const current = sizeAt(performance.now() - started.current, round);
      setSize(current);
      if (current < .95) raf.current = requestAnimationFrame(grow);
    }
    raf.current = requestAnimationFrame(grow);
  }

  function release() {
    if (started.current === null) return;
    const finalSize = sizeAt(performance.now() - started.current, round);
    started.current = null;
    cancelAnimationFrame(raf.current);
    const points = matchScore(finalSize, target);
    const passed = points >= passingScore;
    const streak = points >= comboScore ? combo + 1 : 0;
    const bonus = passed ? points * Math.min(4, 1 + Math.floor(streak / 2)) : 0;
    const updatedTotal = total + bonus;
    const updatedLives = passed ? lives : lives - 1;
    setSize(finalSize);
    setScore(points);
    setHolding(false);
    setCombo(streak);
    setLives(updatedLives);
    setEarned(bonus);
    setTotal(updatedTotal);
    const improved = updatedTotal > best;
    const feedback = Haptics.NotificationFeedbackType;
    Haptics.notificationAsync(passed ? feedback.Success : feedback.Error).catch(() => {});
    play(updatedLives === 0 && improved ? record : points >= comboScore ? success : passed ? close : miss);
    resultMotion.setValue(0);
    Animated.timing(resultMotion, { toValue: 1, duration: 270, useNativeDriver: true }).start();
    if (updatedLives === 0 && improved) {
      setNewBest(true);
      setBest(updatedTotal);
      AsyncStorage.setItem(recordKey, String(updatedTotal)).catch(() => {});
    }
  }

  function restart() {
    play(tap);
    setLives(startingLives);
    setNewBest(false);
    setTotal(0);
    setCombo(0);
    setRound(1);
    setTarget(randomTarget(1));
    setSize(startingSize);
    setScore(null);
  }

  const done = score !== null;
  const gameOver = lives === 0;
  useCompletedGameAd(gameOver);
  const great = done && score >= passingScore;
  const outcome = runReaction({
    record: newBest, success: !gameOver && great, close: score >= 90 || gameOver && total > 0 && total >= best * .75,
  });
  const result = !done ? "" : score === 100 ? "딱 맞았어요!" : great ? "통과!" : score >= 90 ? "아깝다!" : size < target ? "너무 작아요!" : "너무 커요!";

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} bounces={false} scrollEnabled={gameOver}>
        <GameHeader title="딱 맞춰" onExit={onExit} outcome={done ? outcome : undefined} />
        <View style={styles.stage}>
          <View style={styles.hud}>
            <Text style={styles.caption}>라운드 <Text style={styles.best}>{round}</Text></Text>
            <Text style={styles.caption}>점수 <Text style={styles.best}>{total}</Text></Text>
            <Text style={styles.caption}>기회 <Text style={styles.best}>{lives}</Text></Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={translate("누르고 있으면 원이 커져요")}
            disabled={done || best === null} onPressIn={begin} onPressOut={release}
            style={[styles.board, holding && styles.activeBoard, { width: board, height: board }]}>
            <Animated.View pointerEvents="none" style={[styles.canvas, done && score < passingScore && {
              transform: [{ translateX: resultMotion.interpolate({ inputRange: [0, .2, .4, .65, 1], outputRange: [0, -7, 6, -3, 0] }) }],
            }]}>
              <View style={[styles.player, { width: size * board, height: size * board }]} />
              <View style={[styles.target, { width: target * board, height: target * board }]} />
            </Animated.View>
            {great && <LocalizedAnimatedText pointerEvents="none" style={[styles.spark, {
              opacity: resultMotion,
              transform: [{ scale: resultMotion.interpolate({ inputRange: [0, 1], outputRange: [.5, 1] }) }],
            }]}>✦</LocalizedAnimatedText>}
          </Pressable>
          {done ? (
            <Animated.View accessibilityLiveRegion="polite" style={[styles.result, {
              opacity: resultMotion,
              transform: [{ translateY: resultMotion.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
            }]}>
              <MinReaction outcome={outcome} size={gameOver ? 110 : 76} />
              <View style={styles.resultCopy}>
                <Text style={styles.prompt}>{gameOver ? (newBest ? "신기록!" : "도전 종료") : result}</Text>
                <Text style={styles.points}>{gameOver ? total : score}<Text style={styles.unit}>점</Text></Text>
                <Text style={styles.caption}>
                  {gameOver ? formatMessage`최고 기록 ${best ?? 0}점` : earned === 0 ? "기회 −1" : combo > 1 ? formatMessage`${combo} 콤보 · +${earned}점` : formatMessage`+${earned}점`}
                </Text>
              </View>
            </Animated.View>
          ) : (
            <Text style={styles.prompt}>{holding ? "크기가 같아지면 손을 떼요" : "원 위를 꾹 눌러요"}</Text>
          )}
        </View>
        {gameOver
          ? <GameButton label="다시 도전" onPress={restart} />
          : <Text style={styles.instructions}>{combo > 1 ? formatMessage`${combo} 콤보` : "95점 이상이면 통과 · 97점 이상이면 콤보"}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 490, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 8, gap: 10 },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingVertical: 10 },
  hud: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", width: "100%", maxWidth: 370, gap: 6 },
  instructions: { textAlign: "center", color: c.muted, fontSize: 13, fontWeight: "800" },
  caption: { ...gameUI.caption },
  best: { color: c.text, fontSize: 18 },
  board: { justifyContent: "center", alignItems: "center", backgroundColor: c.surface, borderRadius: 30, overflow: "hidden" },
  activeBoard: { backgroundColor: c.secondary },
  canvas: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  target: { position: "absolute", borderRadius: 1000, borderWidth: 3, borderColor: c.text },
  player: { position: "absolute", borderRadius: 1000, backgroundColor: c.primary },
  spark: { position: "absolute", right: "14%", top: "12%", color: c.text, fontSize: 32 },
  prompt: { color: c.text, fontSize: 19, fontWeight: "900", textAlign: "center" },
  result: { flexDirection: "row", alignItems: "center", gap: 12 },
  resultCopy: { alignItems: "center", gap: 3 },
  points: { color: c.text, fontSize: 39, fontWeight: "900", fontVariant: ["tabular-nums"] },
  unit: { fontSize: 20 },
});
