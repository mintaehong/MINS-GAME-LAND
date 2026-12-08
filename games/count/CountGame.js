import { LocalizedText as Text, formatMessage, LocalizedAnimatedText, translate } from "../../localization";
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
import { GameHeader, MinReaction, runReaction, gameUI } from "../../GameChrome";

const recordKey = "count-game.best-points";
const objects = [
  { name: "쿠키", shape: "M20 3c5 0 6 5 9 6 6 0 9 4 8 9 2 4 0 9-4 11-1 6-6 8-11 6-4 4-10 2-12-2-6 0-9-5-7-10-4-4-2-9 3-12 1-6 7-8 14-8Z", detail: "M11 15h1m14-3h1m-10 10h1m12 3h1m-17 6h1", fill: "#FFC38E" },
  { name: "별", shape: "M20 2l5 11 12 2-9 9 3 12-11-6-11 6 2-12-9-9 13-2Z", detail: "M15 20h1m8 0h1m-7 5q2 3 4 0", fill: "#FFE19C" },
  { name: "하트", shape: "M20 9C9-4-3 8 5 20c4 6 10 11 15 16 6-5 12-10 16-16C43 8 31-4 20 9Z", detail: "M8 15q-1-4 3-6m2 12h1", fill: c.primary },
  { name: "컵케이크", shape: "M8 16q0-8 7-9 5-10 10 0 7 1 7 9l-5 17H13Z", detail: "M9 16h22m-13 4 1 9m4-9-1 9", fill: c.secondary },
];

function shuffled(values, random) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function createRound(score, random = Math.random) {
  const minimum = Math.min(15, 3 + Math.floor(score / 2));
  const count = minimum + Math.floor(random() * 4);
  const columns = count > 12 ? 5 : 4;
  const rows = columns === 5 ? 4 : 3;
  const mode = (score + 1) % 5 === 0 ? "surprise" : (score + 1) % 3 === 0 ? "mixed" : "all";
  const target = objects[Math.floor(random() * objects.length)];
  const other = objects.filter((object) => object !== target);
  const answer = mode === "all" ? count : 1 + Math.floor(random() * (count - 1));
  const slots = shuffled(Array.from({ length: columns * rows }, (_, index) => index), random).slice(0, count);
  const positions = slots.map((slot, index) => ({
    id: slot,
    object: index < answer ? target : other[Math.floor(random() * other.length)],
    x: (slot % columns + .5 + (random() - .5) * .3) / columns,
    y: (Math.floor(slot / columns) + .5 + (random() - .5) * .3) / rows,
    angle: (random() - .5) * 48,
    scale: .81 + random() * .28,
  }));
  const distractors = shuffled([-3, -2, -1, 1, 2, 3].map((delta) => answer + delta).filter((value) => value > 0), random);
  const options = shuffled([answer, ...distractors.slice(0, 3)], random);
  return {
    answer, mode, target, columns, positions, options,
    showFor: Math.max(520, 1950 - score * 105) + (mode === "surprise" ? 350 : 0),
    answerFor: Math.max(1700, 3300 - score * 60),
  };
}

function ObjectArt({ object = objects[0], size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessible={false}>
      <Path d={object.shape} fill={object.fill} stroke={c.text} strokeWidth="1.8" strokeLinejoin="round" />
      <Path d={object.detail} fill="none" stroke={c.muted} strokeWidth="2.4" strokeLinecap="round" />
    </Svg>
  );
}

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

export default function CountGame({ onExit }) {
  const { width, height } = useWindowDimensions();
  const boardWidth = Math.min(width - 38, 360);
  const boardHeight = Math.max(200, Math.min(height - 315, boardWidth * .84));
  const [phase, setPhase] = useState("ready");
  const [round, setRound] = useState(null);
  const [score, setScore] = useState(0);
  const [points, setPoints] = useState(0);
  const [combo, setCombo] = useState(0);
  const [earned, setEarned] = useState(0);
  const [left, setLeft] = useState(0);
  const [best, setBest] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [record, setRecord] = useState(false);
  const locked = useRef(true);
  const respondingUntil = useRef(null);
  const expire = useRef(null);
  const reveal = useRef(new Animated.Value(1)).current;
  const reaction = useRef(new Animated.Value(0)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const hit = useAudioPlayer(require("../../assets/audio/success.wav"));
  const miss = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const recordSound = useAudioPlayer(require("../../assets/audio/record.wav"));

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(recordKey).then((raw) => {
      const saved = Number(raw);
      if (active) setBest(Number.isSafeInteger(saved) && saved > 0 ? saved : 0);
    }).catch(() => { if (active) setBest(0); });
    return () => {
      active = false;
      reaction.stopAnimation();
    };
  }, [reaction]);

  useEffect(() => {
    if (phase !== "show") return;
    reveal.setValue(1);
    const animation = Animated.timing(reveal, { toValue: 0, duration: round.showFor, useNativeDriver: false });
    animation.start();
    const timer = setTimeout(() => {
      respondingUntil.current = performance.now() + round.answerFor;
      setLeft(round.answerFor);
      locked.current = false;
      setPhase("guess");
    }, round.showFor);
    return () => {
      clearTimeout(timer);
      animation.stop();
    };
  }, [phase, round, reveal]);

  expire.current = () => choose(null);
  useEffect(() => {
    if (phase !== "guess") return;
    const timer = setInterval(() => {
      if (respondingUntil.current === null) return;
      const remaining = Math.max(0, respondingUntil.current - performance.now());
      setLeft(remaining);
      if (remaining === 0) expire.current();
    }, 55);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "correct") return;
    const timer = setTimeout(() => showRound(score), 670);
    return () => clearTimeout(timer);
  }, [phase, score]);

  function showRound(nextScore) {
    locked.current = true;
    respondingUntil.current = null;
    setChosen(null);
    setRound(createRound(nextScore));
    setPhase("show");
  }

  function start() {
    if (best === null) return;
    setRecord(false);
    setScore(0);
    setPoints(0);
    setCombo(0);
    play(tap);
    showRound(0);
  }

  function choose(number) {
    if (phase !== "guess" || locked.current) return;
    locked.current = true;
    const elapsed = Math.max(0, performance.now() - (respondingUntil.current - round.answerFor));
    respondingUntil.current = null;
    const choice = elapsed >= round.answerFor ? null : number;
    const correct = choice === round.answer;
    setChosen(choice);
    setPhase(correct ? "correct" : "done");
    reaction.setValue(0);
    Animated.timing(reaction, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    if (correct) {
      const streak = elapsed <= 850 ? combo + 1 : 0;
      const bonus = 10 + Math.min(streak, 5) * 3;
      setCombo(streak);
      setEarned(bonus);
      setPoints(points + bonus);
      setScore(score + 1);
      play(hit);
      Haptics.selectionAsync().catch(() => {});
    } else {
      const improved = points > best;
      setRecord(improved);
      if (improved) {
        setBest(points);
        AsyncStorage.setItem(recordKey, String(points)).catch(() => {});
      }
      play(improved ? recordSound : miss);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
  }

  const ready = phase === "ready";
  const done = phase === "done";
  useCompletedGameAd(done);
  const visible = phase === "show" || done;
  const outcome = runReaction({ record: done && record, success: phase === "correct", close: points > 0 && points >= best * .75 });
  const question = round?.mode === "all" ? "몇 개였을까요?" : formatMessage`${round?.target.name}, 몇 개였을까요?`;
  const preview = round?.mode === "mixed" ? formatMessage`${round.target.name}만 세어 봐요`
    : round?.mode === "surprise" ? "기습 질문! 물건을 기억해요" : "눈으로 세어 봐요";
  const message = phase === "show" ? preview : phase === "guess" ? question
    : phase === "correct" ? formatMessage`정답! +${earned}점` : record ? "신기록!" : chosen === null ? "시간 초과!" : "아깝다!";

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        <GameHeader title="몇 개게?" onExit={onExit} outcome={done || phase === "correct" ? outcome : undefined} />
        {ready ? (
          <>
            <View style={styles.intro}>
              <View style={styles.introArt}>
                <ObjectArt object={objects[2]} size={55} /><ObjectArt object={objects[1]} size={73} /><ObjectArt size={55} />
              </View>
              <Text style={styles.headline}>눈 깜박할 새, 몇 개였지?</Text>
              <Text style={styles.caption}>사라진 물건이 몇 개였는지 맞혀요.</Text>
              <Text style={styles.caption}>최고 기록 {best ?? "–"}점</Text>
            </View>
            <GameButton label="시작" onPress={start} />
          </>
        ) : (
          <>
            <View style={styles.hud}>
              <Text style={styles.caption}>정답 <Text style={styles.value}>{score}</Text>개</Text>
              <Text style={styles.caption}>점수 <Text style={styles.value}>{points}</Text></Text>
              <Text style={styles.caption}>최고 <Text style={styles.value}>{best ?? "–"}</Text></Text>
            </View>
            <View style={styles.stage}>
              <View style={[styles.track, { width: boardWidth }]}>
                {phase === "show" && <Animated.View style={[styles.bar, {
                  width: reveal.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }),
                }]} />}
                {phase === "guess" && <View style={[styles.bar, styles.answerBar, { width: `${100 * left / round.answerFor}%` }]} />}
              </View>
              <LocalizedAnimatedText accessibilityLiveRegion="polite" style={[styles.headline, phase === "correct" && {
                transform: [{ translateY: reaction.interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }],
              }]}>{message}</LocalizedAnimatedText>
              {(done || phase === "correct") && <MinReaction size={done ? 90 : 68}
                outcome={outcome} />}
              <Animated.View style={[styles.board, { width: boardWidth, height: boardHeight }, done && {
                transform: [{ translateX: reaction.interpolate({ inputRange: [0, .2, .4, .65, 1], outputRange: [0, -7, 6, -4, 0] }) }],
              }]}>
                {visible ? round.positions.map((position) => {
                  const size = boardWidth / round.columns * .58 * position.scale;
                  return (
                    <View key={position.id} pointerEvents="none" style={[styles.object, {
                      left: boardWidth * position.x - size / 2, top: boardHeight * position.y - size / 2,
                      transform: [{ rotate: `${position.angle}deg` }],
                    }]}><ObjectArt object={position.object} size={size} /></View>
                  );
                }) : <Text style={styles.question}>?</Text>}
              </Animated.View>
              {phase === "correct" && combo > 0 && <Text style={styles.combo}>COMBO {combo}</Text>}
              {done && <Text style={styles.caption}>
                {chosen === null ? "시간 초과" : formatMessage`내 답 ${chosen}개`} · 정답 {round.mode === "all" ? "" : `${translate(round.target.name)} `}{round.answer}개
              </Text>}
            </View>
            {done ? <GameButton label="다시 하기" onPress={start} /> : (
              <View style={styles.options}>
                {phase === "show" ? round.options.map((number) => (
                  <View key={number} style={[styles.option, styles.waitingOption]} />
                )) : round.options.map((number) => (
                  <Pressable key={number} accessibilityRole="button" accessibilityLabel={formatMessage`${number}개`}
                    disabled={phase !== "guess"} onPress={() => choose(number)}
                    style={({ pressed }) => [styles.option, phase === "correct" && number === chosen && styles.correctOption, pressed && styles.pressed]}>
                    <Text style={styles.answer}>{number}</Text>
                  </Pressable>
                ))}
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
  content: { flexGrow: 1, width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 10, gap: 10 },
  intro: { flex: 1, minHeight: 250, alignItems: "center", justifyContent: "center", gap: 12 },
  introArt: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.surface, borderRadius: 25, paddingHorizontal: 20, paddingVertical: 18 },
  headline: { color: c.text, fontSize: 23, fontWeight: "900", textAlign: "center" },
  caption: { ...gameUI.caption, textAlign: "center" },
  hud: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  value: { ...gameUI.number, fontSize: 21 },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 10, gap: 12 },
  track: { ...gameUI.track },
  bar: { height: 7, backgroundColor: c.primary },
  answerBar: { backgroundColor: c.muted },
  combo: { color: c.text, fontWeight: "900", backgroundColor: c.secondary, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  board: { backgroundColor: c.surface, borderRadius: 25, overflow: "hidden", justifyContent: "center", alignItems: "center" },
  object: { position: "absolute" },
  question: { color: c.muted, fontSize: 87, fontWeight: "900" },
  options: { flexDirection: "row", gap: 7 },
  option: { flex: 1, minHeight: 62, backgroundColor: c.primary, alignItems: "center", justifyContent: "center", borderWidth: 2, borderBottomWidth: 4, borderColor: c.text, borderRadius: 15 },
  waitingOption: { backgroundColor: c.surface, borderColor: c.secondary },
  correctOption: { backgroundColor: c.background, borderColor: c.muted },
  answer: { color: c.text, fontSize: 27, fontWeight: "900", fontVariant: ["tabular-nums"] },
  pressed: gameUI.press,
});
