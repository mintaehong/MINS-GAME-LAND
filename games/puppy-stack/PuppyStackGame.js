import { LocalizedText as Text, translate } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import GameButton from "../../GameButton";
import { boardWidth, puppyHeight, puppyWidthAt, floorY, platform, supportsTower } from "./puppyPhysics";
import { colors as c } from "../../theme";
import { GameHeader, MinReaction, StackPuppy, runReaction, gameUI } from "../../GameChrome";

// The original key keeps records earned before the mascot change.
const recordKey = "cat-stack.best";
const boardHeight = 430;
const spawnY = 45;
const laneLeft = 42;
const laneRight = boardWidth - laneLeft;

function resetRound() {
  return { phase: "ready", stack: [], x: boardWidth / 2, y: spawnY, direction: 1, velocity: 0, collapse: 0, score: 0 };
}

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

export default function PuppyStackGame({ onExit }) {
  const { width, height } = useWindowDimensions();
  const scale = Math.min((width - 36) / boardWidth, Math.max(290, height - 222) / boardHeight, 1.3);
  const model = useRef(null);
  if (!model.current) model.current = resetRound();
  const [frame, setFrame] = useState(model.current);
  const [best, setBest] = useState(null);
  const [record, setRecord] = useState(false);
  const dropSound = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const landSound = useAudioPlayer(require("../../assets/audio/close.wav"));
  const failSound = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const recordSound = useAudioPlayer(require("../../assets/audio/record.wav"));

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(recordKey).then((value) => {
      const saved = Number(value);
      if (active) setBest(Number.isSafeInteger(saved) && saved > 0 ? saved : 0);
    }).catch(() => { if (active) setBest(0); });
    return () => { active = false; };
  }, []);

  const live = frame.phase !== "ready" && frame.phase !== "done";
  useEffect(() => {
    if (!live) return;
    let last;
    let raf;
    function tick(now) {
      const dt = Math.min((now - (last ?? now)) / 1000, .035);
      last = now;
      const next = model.current;
      if (next.phase === "aim") {
        next.x += next.direction * (115 + Math.min(next.score, 18) * 14) * dt;
        if (next.x < laneLeft || next.x > laneRight) {
          next.x = Math.min(laneRight, Math.max(laneLeft, next.x));
          next.direction *= -1;
        }
      } else if (next.phase === "fall") {
        next.velocity += 1050 * dt;
        next.y += next.velocity * dt;
        const touchdown = floorY - (next.stack.length + 1) * puppyHeight + cameraOffset(next);
        const under = next.stack.at(-1);
        const support = under ? { x: under.x, width: puppyWidthAt(next.stack.length - 1) } : platform;
        const overlaps = Math.abs(next.x - support.x) < (puppyWidthAt(next.stack.length) + support.width) / 2;
        if (next.y >= touchdown && overlaps) {
          const stack = [...next.stack, { x: next.x }];
          next.y = touchdown;
          if (supportsTower(stack)) {
            next.stack = stack;
            next.score++;
            next.y = spawnY;
            next.phase = "aim";
            next.direction = next.x < boardWidth / 2 ? 1 : -1;
            play(landSound);
            Haptics.selectionAsync().catch(() => {});
          } else {
            next.phase = "collapse";
          }
        } else if (next.y >= boardHeight - puppyHeight / 2) {
          next.phase = "collapse";
        }
        if (next.phase === "collapse") {
          const improved = next.score > best;
          setRecord(improved);
          play(improved ? recordSound : failSound);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
          if (improved) {
            AsyncStorage.setItem(recordKey, String(next.score)).catch(() => {});
          }
        }
      } else if (next.phase === "collapse") {
        next.collapse = Math.min(1, next.collapse + dt * 2.4);
        if (next.collapse === 1) {
          next.phase = "done";
          if (next.score > best) setBest(next.score);
        }
      }
      setFrame({ ...next });
      if (next.phase !== "done") raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [best, failSound, landSound, live, recordSound]);

  function start() {
    if (best === null) return;
    const next = { ...resetRound(), phase: "aim" };
    model.current = next;
    setFrame({ ...next });
    setRecord(false);
    play(dropSound);
  }

  function drop() {
    if (model.current.phase !== "aim") return;
    model.current.phase = "fall";
    model.current.velocity = 80;
    setFrame({ ...model.current });
    play(dropSound);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }

  const offset = cameraOffset(frame);
  const fallDirection = frame.x < (frame.stack.at(-1)?.x ?? platform.x) ? -1 : 1;
  const done = frame.phase === "done";
  useCompletedGameAd(done);
  const outcome = runReaction({ record, close: frame.score > 0 && frame.score >= best * .75 });
  const collapse = frame.collapse;
  const platformY = (floorY + offset) * scale;
  const firstVisible = Math.max(0, frame.stack.length - 12);

  function renderPuppy(puppy, y, index, falling) {
    const puppyWidth = puppyWidthAt(index);
    const lean = collapse * fallDirection;
    const slide = falling ? 35 : (index + 1) * 10;
    return (
      <View key={falling ? "mover" : index} pointerEvents="none" style={[styles.puppy, {
        left: (puppy.x - puppyWidth / 2 + lean * slide) * scale,
        top: (y + collapse * (falling ? 56 : index * 10 + 18)) * scale,
        transform: [{ rotate: `${lean * (falling ? 60 : 16 + index * 4)}deg` }],
      }]}>
        <StackPuppy width={puppyWidth * scale} height={puppyHeight * scale} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        <GameHeader title="강아지 쌓기" onExit={onExit} outcome={done ? outcome : undefined} />
        <View style={styles.scores}>
          <Text style={styles.caption}>쌓은 강아지 <Text style={styles.number}>{frame.score}</Text></Text>
          <Text style={styles.caption}>최고 기록 <Text style={styles.number}>{best ?? "–"}</Text></Text>
        </View>
        <View style={styles.playArea}>
        <Pressable accessibilityRole="button" accessibilityLabel={translate("강아지 떨어뜨리기")}
          disabled={frame.phase !== "aim"} onPress={drop} style={[styles.board, { width: boardWidth * scale, height: boardHeight * scale }]}>
          <View pointerEvents="none" style={[styles.rail, { left: 28 * scale, right: 28 * scale, top: 28 * scale }]} />
          <View pointerEvents="none" style={[styles.platform, {
            left: (platform.x - platform.width / 2) * scale, top: platformY, width: platform.width * scale,
          }]} />
          {frame.stack.slice(firstVisible).map((puppy, index) => {
            const layer = firstVisible + index;
            return renderPuppy(puppy, floorY - (layer + 1) * puppyHeight + offset, layer, false);
          })}
          {renderPuppy(frame, frame.y, frame.score, true)}
          {done && <View pointerEvents="none" style={styles.reaction}>
            <MinReaction size={142} outcome={outcome} />
            <Text style={styles.resultScore}>{frame.score}마리</Text>
          </View>}
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={styles.prompt}>
          {done ? (record ? "신기록!" : "탑이 무너졌어요!") : frame.phase === "ready" ? "강아지를 떨어뜨려 높이 쌓아요" : "타이밍에 맞춰 탭!"}
        </Text>
        </View>
        {frame.phase === "ready" || done
          ? <GameButton label={done ? "다시 하기" : "시작"} onPress={start} />
          : <GameButton label="떨어뜨리기" onPress={drop} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function cameraOffset(frame) {
  return Math.max(0, frame.stack.length * puppyHeight - 245);
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 490, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 8, gap: 10 },
  scores: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  playArea: { flexGrow: 1, justifyContent: "center", gap: 9 },
  caption: { ...gameUI.caption },
  number: { ...gameUI.number, fontSize: 24 },
  board: { ...gameUI.arena, alignSelf: "center", overflow: "hidden", backgroundColor: c.surface, borderRadius: 24 },
  rail: { position: "absolute", height: 2, backgroundColor: c.primary },
  platform: { position: "absolute", height: 13, borderRadius: 6, backgroundColor: c.primary, borderWidth: 2, borderColor: c.text },
  puppy: { position: "absolute" },
  reaction: { ...StyleSheet.absoluteFillObject, justifyContent: "center", alignItems: "center" },
  resultScore: { color: c.text, fontSize: 30, fontWeight: "900" },
  prompt: { color: c.muted, textAlign: "center", fontSize: 14, fontWeight: "800" },
});
