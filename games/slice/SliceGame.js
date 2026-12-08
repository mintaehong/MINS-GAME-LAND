import { LocalizedText as Text, translate } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Polygon } from "react-native-svg";
import GameButton from "../../GameButton";
import { slicePolygon } from "./sliceGeometry";
import { colors as c } from "../../theme";
import { GameHeader, MinReaction, runReaction, gameUI } from "../../GameChrome";

const recordKey = "slice-game.best-ten";
const canvasSize = 300;
const oval = (rx, ry) => Array.from({ length: 96 }, (_, index) => {
  const angle = index * Math.PI / 48;
  return [rx * Math.cos(angle), ry * Math.sin(angle)];
});
const wedge = Array.from({ length: 49 }, (_, index) => {
  const angle = index * Math.PI / 48;
  return [101 * Math.cos(angle), 104 * Math.sin(angle) - 46];
});
const cookie = Array.from({ length: 96 }, (_, index) => {
  const angle = index * Math.PI / 48;
  const radius = 87 + 4 * Math.cos(9 * angle) + 4 * Math.sin(3 * angle);
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
});
const star = Array.from({ length: 10 }, (_, index) => {
  const angle = index * Math.PI / 5 - Math.PI / 2;
  const radius = index % 2 === 0 ? [109, 100, 97, 94, 103][index / 2] : 46;
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
});
const foods = [
  { name: "딸기 케이크", kind: "cake", fill: c.secondary, outline: oval(90, 83) },
  { name: "페퍼로니 피자", kind: "pizza", fill: "#FFE0AB", outline: oval(95, 89) },
  { name: "수박", kind: "melon", fill: c.red, outline: wedge },
  { name: "버터 토스트", kind: "toast", fill: "#F0BF8D", outline: [[-74,66],[-79,-31],[-89,-42],[-87,-59],[-70,-77],[-38,-86],[35,-88],[69,-76],[86,-59],[91,-43],[78,-28],[71,69],[56,83],[-57,81]] },
  { name: "초코칩 쿠키", kind: "cookie", fill: "#F5C998", outline: cookie },
  { name: "샌드위치", kind: "sandwich", fill: "#FFD1A3", outline: [[-93,66],[-36,-69],[-26,-83],[-15,-85],[93,48],[96,61],[83,72],[-79,77]] },
  { name: "치즈 조각", kind: "cheese", fill: "#FFE0AB", outline: [[-96,45],[-46,-67],[23,-58],[89,-19],[99,51],[39,76],[-61,67]] },
  { name: "물고기 과자", kind: "fish", fill: "#F4BF8E", outline: [[-103,0],[-84,-32],[-37,-56],[9,-54],[47,-25],[91,-57],[100,-39],[86,0],[100,39],[91,57],[48,28],[16,49],[-38,58],[-78,38]] },
  { name: "별 모양 젤리", kind: "star", fill: c.primary, outline: star },
  { name: "울퉁불퉁 도형", kind: "shape", fill: c.secondary, outline: [[-91, -40], [-38, -85], [7, -55], [65, -79], [101, -20], [63, 12], [86, 58], [10, 88], [-15, 44], [-75, 63], [-61, 5]] },
];

function makeRound(index) {
  const food = foods[index];
  const angle = (Math.random() - .5) * Math.min(62, 12 + index * 7);
  const x = 150 + (Math.random() - .5) * 27;
  const y = 150 + (Math.random() - .5) * 22;
  const radians = angle * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const points = food.outline.map(([dx, dy]) => ({ x: x + dx * cos - dy * sin, y: y + dx * sin + dy * cos }));
  return { food, points, transform: `translate(${x} ${y}) rotate(${angle})` };
}

function pathPoints(points) {
  return points.map(({ x, y }) => `${x},${y}`).join(" ");
}

function Details({ kind }) {
  if (kind === "cake") return (
    <>
      <Circle r="68" stroke={c.background} strokeWidth="9" strokeDasharray="3 12" strokeLinecap="round" fill="none" />
      <Path d="M-35-21q12-17 24 0m32 31q12-17 24 0m-58 27q12-17 24 0" fill="none" stroke={c.red} strokeWidth="5" strokeLinecap="round" />
    </>
  );
  if (kind === "pizza") return (
    <>
      <Circle r="71" fill={c.background} stroke="#E9A970" strokeWidth="4" />
      {[[-37,-37],[17,-49],[46,-11],[-15,-8],[-43,24],[8,41],[44,34]].map(([x, y]) =>
        <Circle key={x} cx={x} cy={y} r="10" fill={c.red} stroke={c.muted} strokeWidth="1.5" />
      )}
      <Path d="m-28 6 7 4m44 8 8-5m-27-31 6-5" stroke={c.muted} strokeLinecap="round" strokeWidth="3" />
    </>
  );
  if (kind === "melon") return (
    <>
      <Path d="M100-46A101 104 0 0 1-100-46" stroke="#A6BD8D" strokeWidth="13" fill="none" />
      <Path d="M-56-24l3 6m36-12 2 7m29 4v7m40-15-2 6m-77 26 4 6m35 10 1 6m26-21-3 6"
        stroke={c.text} strokeWidth="4" strokeLinecap="round" />
    </>
  );
  if (kind === "toast") return (
    <>
      <Path d="M-59 62-65-36Q-82-54-52-67-12-78 46-68 74-61 66-38L56 66Q2 82-59 62Z" fill={c.background} stroke="#D99D69" strokeWidth="3" />
      <Path d="m-27-19 30-10 12 23-29 10z" fill="#FFD483" stroke={c.muted} strokeWidth="2" />
      <Path d="M-35 28h3m49 13h3m15-37h3" fill="none" stroke={c.muted} strokeWidth="3" strokeLinecap="round" />
    </>
  );
  if (kind === "cookie") return (
    <Path d="m-51-30 12-6 5 12-12 5zm38-25 10-5 7 10-8 8zm38 15 13 6-6 12-13-5zm22 28 12 6-8 10-12-6zm-58-2 10 7-7 9-11-7zm-50 28 10-7 7 10-9 9zm31 26 12 6-7 11-11-6zm48-12 12-5 4 13-12 5zm30 18 9-4 4 9-8 5z"
      fill={c.muted} />
  );
  if (kind === "sandwich") return (
    <>
      <Path d="M-93 47q15-9 29 0t29 0 29 0 29 0 29 0 29 0" stroke="#A6BD8D" strokeWidth="9" fill="none" />
      <Path d="M-90 61h180" stroke={c.primary} strokeWidth="6" />
      <Path d="m-24-54 76 86-108 4z" fill={c.background} stroke="#E9AD74" strokeWidth="3" strokeLinejoin="round" />
    </>
  );
  if (kind === "cheese") return (
    <>
      <Path d="m-90 44 139 13 48-12" stroke="#E9A970" strokeWidth="6" fill="none" strokeLinejoin="round" />
      {[[-47,13,10],[1,-25,15],[40,15,12],[-9,28,7],[62,-17,6]].map(([x, y, radius]) =>
        <Circle key={x} cx={x} cy={y} r={radius} fill="#F2BC79" />
      )}
    </>
  );
  if (kind === "fish") return (
    <>
      <Circle cx="-64" cy="-9" r="5" fill={c.text} />
      <Path d="M-42-25q18 25 0 51m33-16q14-20 26-9m30-16 37-24m-37 55 37 24" fill="none" stroke={c.muted} strokeWidth="3" strokeLinecap="round" />
    </>
  );
  if (kind === "star") return (
    <Path d="M-34-17q14-13 28-11m-38 34 5 6m47 14 20-7m10-7 4-5" fill="none" stroke={c.background} strokeWidth="6" strokeLinecap="round" />
  );
  return <Path d="m-47 15 16-16m-4 35 34-34m-12 45 46-46m0 31 20-20" stroke={c.primary} strokeWidth="6" strokeLinecap="round" />;
}

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

export default function SliceGame({ onExit }) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width - 36, Math.max(220, height - 265), 365);
  const [index, setIndex] = useState(0);
  const [round, setRound] = useState(() => makeRound(0));
  const [best, setBest] = useState(null);
  const [newBest, setNewBest] = useState(false);
  const [total, setTotal] = useState(0);
  const [stroke, setStroke] = useState(null);
  const [result, setResult] = useState(null);
  const [hint, setHint] = useState(false);
  const liveStroke = useRef(null);
  const advanced = useRef(true);
  const motion = useRef(new Animated.Value(0)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const success = useAudioPlayer(require("../../assets/audio/success.wav"));
  const miss = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const record = useAudioPlayer(require("../../assets/audio/record.wav"));

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(recordKey).then((raw) => {
      const value = Number(raw);
      if (active) setBest(Number.isSafeInteger(value) && value > 0 ? value : 0);
    }).catch(() => { if (active) setBest(0); });
    return () => {
      active = false;
      motion.stopAnimation();
    };
  }, [motion]);

  const complete = result !== null && index === foods.length - 1;
  useCompletedGameAd(complete);

  function point(event) {
    if (Platform.OS === "web") {
      const bounds = event.currentTarget.getBoundingClientRect();
      return { x: (event.clientX - bounds.left) * canvasSize / size, y: (event.clientY - bounds.top) * canvasSize / size };
    }
    const { locationX, locationY } = event.nativeEvent;
    return Number.isFinite(locationX) && Number.isFinite(locationY)
      ? { x: locationX * canvasSize / size, y: locationY * canvasSize / size }
      : null;
  }

  function begin(event) {
    const start = point(event);
    if (!start || result || liveStroke.current) return;
    liveStroke.current = { start, end: start };
    setStroke(liveStroke.current);
    setHint(false);
    play(tap);
  }

  function move(event) {
    const end = point(event);
    if (!end || !liveStroke.current) return;
    liveStroke.current = { ...liveStroke.current, end };
    setStroke(liveStroke.current);
  }

  function cancel() {
    liveStroke.current = null;
    setStroke(null);
  }

  function finish(event) {
    if (!liveStroke.current) return;
    const cut = { ...liveStroke.current, end: point(event) ?? liveStroke.current.end };
    const outcome = slicePolygon(round.points, cut.start, cut.end);
    liveStroke.current = null;
    if (!outcome) {
      setStroke(null);
      setHint(true);
      return;
    }
    const updated = total + outcome.score;
    const improved = index === foods.length - 1 && updated > best;
    advanced.current = false;
    setStroke(cut);
    setResult(outcome);
    setTotal(updated);
    motion.setValue(0);
    Animated.timing(motion, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    play(improved ? record : outcome.score >= 90 ? success : miss);
    Haptics.notificationAsync(outcome.score >= 90 ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
    if (improved) {
      setNewBest(true);
      setBest(updated);
      AsyncStorage.setItem(recordKey, String(updated)).catch(() => {});
    }
  }

  function next() {
    if (advanced.current) return;
    advanced.current = true;
    const nextIndex = complete ? 0 : index + 1;
    if (complete) setTotal(0);
    setIndex(nextIndex);
    setRound(makeRound(nextIndex));
    setResult(null);
    setNewBest(false);
    setHint(false);
    setStroke(null);
    play(tap);
  }

  const rounded = result ? Math.round(result.ratio * 10) / 10 : 0;
  const outcome = runReaction({
    record: newBest,
    success: complete ? total >= 940 : result?.score >= 96,
    close: complete ? total >= 820 : result?.score >= 85,
  });
  const boardHandlers = Platform.OS === "web" ? {
    onPointerDown: (event) => {
      if (best === null || result || !event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      begin(event);
    },
    onPointerMove: (event) => { if (event.isPrimary) move(event); },
    onPointerUp: (event) => { if (event.isPrimary) finish(event); },
    onPointerCancel: cancel,
  } : {
    onStartShouldSetResponder: () => best !== null && !result,
    onResponderGrant: begin,
    onResponderMove: move,
    onResponderRelease: finish,
    onResponderTerminate: cancel,
    onResponderTerminationRequest: () => false,
  };
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} bounces={false} scrollEnabled={!!result}>
        <GameHeader title="정확히 반반" onExit={onExit} outcome={result ? outcome : undefined} />
        {!complete && <View style={styles.hud}>
          <Text style={styles.caption}><Text style={styles.value}>{index + 1}</Text> / {foods.length}</Text>
          <Text style={styles.caption}>점수 <Text style={styles.value}>{total}</Text></Text>
          <Text style={styles.caption}>최고 <Text style={styles.value}>{best ?? "–"}</Text></Text>
        </View>}
        {complete ? (
          <Animated.View accessibilityLiveRegion="polite" style={[styles.stage, { opacity: motion, transform: [{
            translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }),
          }] }]}>
            <MinReaction outcome={outcome} size={157} />
            {newBest && <Text style={styles.finalTitle}>신기록!</Text>}
            <Text accessibilityRole="header" style={styles.finalTitle}>{foods.length}문제 완료</Text>
            <Text style={styles.finalScore}>{total.toLocaleString("ko-KR")}<Text style={styles.finalUnit}>점</Text></Text>
            <Text style={styles.finalMax}>{(foods.length * 100).toLocaleString("ko-KR")}점 만점</Text>
            <View style={styles.finalDetails}>
              <Text style={styles.caption}>최고 기록 <Text style={styles.value}>{best?.toLocaleString("ko-KR")}점</Text></Text>
              <Text style={styles.caption}>마지막 컷 {rounded.toFixed(1)}% / {(100 - rounded).toFixed(1)}%</Text>
            </View>
          </Animated.View>
        ) : <View style={styles.stage}>
          <Text style={styles.foodName}>{round.food.name}</Text>
          <View accessible accessibilityLabel={translate("도형을 가로질러 그을 영역")} {...boardHandlers}
            style={[styles.board, { width: size, height: size }, Platform.OS === "web" && styles.webBoard]}>
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Svg width={size} height={size} viewBox="0 0 300 300" accessible={false}>
                <Defs><ClipPath id="slice-food"><Polygon points={pathPoints(round.points)} /></ClipPath></Defs>
                <Polygon points={pathPoints(round.points)} fill={round.food.fill} />
                <G clipPath="url(#slice-food)">
                  <G transform={round.transform}><Details kind={round.food.kind} /></G>
                  {result && <Polygon points={pathPoints(result.halves[0])} fill={c.primary} opacity=".25" />}
                </G>
                <Polygon points={pathPoints(round.points)} fill="none" stroke={c.text} strokeWidth="3" strokeLinejoin="round" />
                {stroke && <Line x1={stroke.start.x} y1={stroke.start.y} x2={stroke.end.x} y2={stroke.end.y}
                  stroke={c.text} strokeWidth={result ? 3 : 2} strokeLinecap="round" strokeDasharray={result ? undefined : "5 5"} />}
              </Svg>
            </View>
          </View>
          {result ? (
            <Animated.View accessibilityLiveRegion="polite" style={[styles.cutResult, { opacity: motion, transform: [{
              translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }),
            }] }]}>
              <MinReaction outcome={outcome} size={72} />
              <View style={styles.outcome}>
                <Text style={styles.ratio}>{rounded.toFixed(1)}% <Text style={styles.separator}>/</Text> {(100 - rounded).toFixed(1)}%</Text>
                <Text style={styles.prompt}>+{result.score}점</Text>
              </View>
            </Animated.View>
          ) : <Text style={styles.prompt}>{hint ? "양쪽 끝까지 길게 그어요" : "가로질러 그어서 반으로 나눠요"}</Text>}
        </View>}
        {result && <View
          onPointerUp={Platform.OS === "web" ? (event) => { if (event.pointerType === "touch") next(); } : undefined}
          style={Platform.OS === "web" && styles.webButton}>
          <GameButton label={complete ? "다시 하기" : "다음 도형"} onPress={next} />
        </View>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 490, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 10, gap: 12 },
  hud: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  caption: { ...gameUI.caption },
  value: { ...gameUI.number, fontSize: 20 },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", gap: 11, paddingVertical: 6 },
  foodName: { color: c.text, fontSize: 19, fontWeight: "900" },
  board: { backgroundColor: c.surface, borderRadius: 28, overflow: "hidden" },
  webBoard: { touchAction: "none" },
  webButton: { touchAction: "manipulation" },
  prompt: { color: c.muted, fontSize: 15, fontWeight: "800", textAlign: "center" },
  outcome: { alignItems: "center", gap: 4 },
  cutResult: { flexDirection: "row", alignItems: "center", gap: 12 },
  ratio: { color: c.text, fontSize: 27, fontWeight: "900", fontVariant: ["tabular-nums"] },
  separator: { color: c.muted, fontSize: 21 },
  finalTitle: { color: c.muted, fontSize: 20, fontWeight: "900" },
  finalScore: { color: c.text, fontSize: 74, fontWeight: "900", letterSpacing: -3, fontVariant: ["tabular-nums"] },
  finalUnit: { fontSize: 28, letterSpacing: 0 },
  finalMax: { color: c.text, fontSize: 22, fontWeight: "900" },
  finalDetails: { alignItems: "center", gap: 7, paddingTop: 12 },
});
