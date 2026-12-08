import { LocalizedText as Text, formatMessage, translate } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import Svg, { Path } from "react-native-svg";
import GameButton from "../../GameButton";
import { GameHeader, MinMascot, MinReaction, runReaction } from "../../GameChrome";
import { comparePlayers, difficulties, drawNumber, judgeNumber } from "./numberBaseball";
import { colors as c } from "../../theme";

const recordKey = "number-baseball.records";
const title = "숫자야구";
const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "delete", "0", "submit"];
const player = (answer) => ({ answer, guesses: [], notes: Array(answer.length).fill(""), elapsed: 0, won: false, done: false });
const clock = (ms) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
};
const preciseClock = (ms) => `${clock(ms)}.${String(ms % 1000).padStart(3, "0")}`;

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

function Slots({ values, length, concealed = false }) {
  return (
    <View style={styles.slots}>
      {Array.from({ length }, (_, index) => (
        <View key={index} style={[styles.slot, values[index] && styles.filledSlot]}>
          <Text style={[styles.digit, !values[index] && styles.blank]}>{values[index] ? (concealed ? "●" : values[index]) : "?"}</Text>
        </View>
      ))}
    </View>
  );
}

function ScoreTag({ result }) {
  return (
    <View style={styles.tags}>
      <Text style={[styles.tag, styles.strikeTag]}>{result.strikes}S</Text>
      <Text style={[styles.tag, styles.ballTag]}>{result.balls}B</Text>
      <Text style={[styles.tag, result.outs > 0 ? styles.outTag : styles.noOutTag]}>{result.outs}OUT</Text>
    </View>
  );
}

function Batter({ motion, strikes }) {
  return (
    <View pointerEvents="none" style={styles.batter}>
      <MinMascot size={54} mood={strikes ? "cheer" : "play"} />
      <Animated.View style={[styles.bat, { transform: [{
        rotate: motion.interpolate({ inputRange: [0, .34, 1], outputRange: ["-38deg", "55deg", "-38deg"] }),
      }] }]}>
        <Svg width={37} height={37} viewBox="0 0 38 38" accessible={false}>
          <Path d="M8 31l17-22q5-7 9-2 3 4-2 8L12 34l-2 3-5-4z" fill="#E5A961" stroke={c.text} strokeWidth="2" strokeLinejoin="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}

export default function NumberBaseballGame({ onExit }) {
  const [records, setRecords] = useState(null);
  const [difficulty, setDifficulty] = useState(1);
  const [configuration, setConfiguration] = useState(difficulties[1]);
  const [mode, setMode] = useState("solo");
  const [phase, setPhase] = useState("menu");
  const [players, setPlayers] = useState([]);
  const [turn, setTurn] = useState(0);
  const [firstSecret, setFirstSecret] = useState("");
  const [draft, setDraft] = useState("");
  const [noteIndex, setNoteIndex] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [streak, setStreak] = useState(0);
  const [record, setRecord] = useState(false);
  const started = useRef(0);
  const locked = useRef(false);
  const swing = useRef(new Animated.Value(0)).current;
  const history = useRef(null);
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const hit = useAudioPlayer(require("../../assets/audio/close.wav"));
  const homeRun = useAudioPlayer(require("../../assets/audio/success.wav"));
  const fail = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const recordSound = useAudioPlayer(require("../../assets/audio/record.wav"));
  const active = players[turn];
  const last = active?.guesses.at(-1);
  const duel = mode === "duel";
  const editingNote = phase === "play" && noteIndex !== null;

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(recordKey).then((raw) => {
      const data = JSON.parse(raw);
      if (mounted) setRecords(data && typeof data === "object" ? data : {});
    }).catch(() => { if (mounted) setRecords({}); });
    return () => {
      mounted = false;
      swing.stopAnimation();
    };
  }, [swing]);

  useEffect(() => {
    if (phase !== "play") return;
    const timer = setInterval(() => setElapsed(active.elapsed + performance.now() - started.current), 200);
    return () => clearInterval(timer);
  }, [phase, active]);

  function beginTurn(index, base = 0) {
    setTurn(index);
    setElapsed(base);
    started.current = performance.now();
    setDraft("");
    setNoteIndex(null);
    locked.current = false;
    setPhase("play");
  }

  function begin(nextMode, nextStreak = 0) {
    if (records === null) return;
    const tier = nextMode === "streak" ? Math.min(3, difficulty + nextStreak) : difficulty;
    const rules = difficulties[tier];
    setMode(nextMode);
    setConfiguration(nextMode === "streak" && difficulty + nextStreak > 3
      ? { ...rules, attempts: Math.max(8, rules.attempts - (difficulty + nextStreak - 3)) }
      : rules);
    setStreak(nextStreak);
    setRecord(false);
    setDraft("");
    setNoteIndex(null);
    play(tap);
    if (nextMode === "duel") {
      setPlayers([]);
      setFirstSecret("");
      setTurn(0);
      locked.current = false;
      setPhase("secret");
    } else {
      setPlayers([player(drawNumber(rules.digits))]);
      beginTurn(0);
    }
  }

  function saveWinner(guesses, time) {
    if (mode === "streak") {
      const next = streak + 1;
      if (next > (records.streak ?? 0)) {
        const updated = { ...records, streak: next };
        setRecords(updated);
        setRecord(true);
        AsyncStorage.setItem(recordKey, JSON.stringify(updated)).catch(() => {});
        return true;
      }
      return false;
    }
    const key = configuration.id;
    const previous = records[key];
    const best = { guesses: Math.min(previous?.guesses ?? Infinity, guesses), time: Math.min(previous?.time ?? Infinity, time) };
    const improved = !previous || best.guesses < previous.guesses || best.time < previous.time;
    if (improved) {
      const updated = { ...records, [key]: best };
      setRecords(updated);
      setRecord(true);
      AsyncStorage.setItem(recordKey, JSON.stringify(updated)).catch(() => {});
    }
    return improved;
  }

  function celebrate(strikes, won, improved) {
    if (strikes > 0) {
      swing.stopAnimation();
      swing.setValue(0);
      Animated.timing(swing, { toValue: 1, duration: 360, useNativeDriver: true }).start();
    }
    if (won) {
      play(improved ? recordSound : homeRun);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      play(strikes > 0 ? hit : tap);
      if (strikes > 0) Haptics.selectionAsync().catch(() => {});
    }
  }

  function submit() {
    if (locked.current || draft.length !== configuration.digits) return;
    locked.current = true;
    if (phase === "secret") {
      if (turn === 0) {
        setFirstSecret(draft);
        setTurn(1);
        setPhase("secret-pass");
      } else {
        setPlayers([player(draft), player(firstSecret)]);
        setTurn(0);
        setFirstSecret("");
        setPhase("pass");
      }
      setDraft("");
      play(tap);
      return;
    }
    if (phase !== "play") return;
    const result = judgeNumber(active.answer, draft);
    const won = result.strikes === configuration.digits;
    const guesses = [...active.guesses, { guess: draft, ...result }];
    const done = won || guesses.length === configuration.attempts;
    const time = Math.round(active.elapsed + performance.now() - started.current);
    const updated = { ...active, guesses, won, done, elapsed: duel || done ? time : active.elapsed };
    const nextPlayers = players.map((entry, index) => index === turn ? updated : entry);
    setPlayers(nextPlayers);
    setDraft("");
    const improved = !duel && won ? saveWinner(guesses.length, time) : false;
    celebrate(result.strikes, won, improved);
    if (!duel && done) {
      if (!won) {
        play(fail);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      }
      setElapsed(time);
      setPhase("result");
      return;
    }
    if (duel) {
      if (nextPlayers.every((entry) => entry.done)) setPhase("result");
      else {
        const other = turn === 0 ? 1 : 0;
        setTurn(nextPlayers[other].done ? turn : other);
        setPhase("pass");
      }
      return;
    }
    locked.current = false;
  }

  function press(key) {
    if (editingNote) {
      if (key === "submit") setNoteIndex(null);
      else {
        const index = noteIndex;
        setPlayers((previous) => previous.map((entry, playerIndex) => {
          if (playerIndex !== turn) return entry;
          const notes = entry.notes.slice();
          notes[index] = key === "delete" ? "" : key;
          return { ...entry, notes };
        }));
        if (key !== "delete") setNoteIndex(Math.min(index + 1, configuration.digits - 1));
      }
      play(tap);
      return;
    }
    if (key === "submit") {
      submit();
      return;
    }
    if (locked.current) return;
    if (key === "delete") setDraft((value) => value.slice(0, -1));
    else setDraft((value) => value.length < configuration.digits && !value.includes(key) ? value + key : value);
    play(tap);
  }

  const inputPhase = phase === "play" || phase === "secret";
  const settings = difficulties[difficulty];
  const presentBest = records?.[settings.id];
  const battleResult = phase === "result" && duel ? comparePlayers(players[0], players[1]) : 0;
  useCompletedGameAd(phase === "result");
  const outcome = runReaction({
    record, success: duel ? battleResult !== 0 : !!active?.won,
    close: duel || (last && last.strikes >= configuration.digits - 1),
  });

  return (
    <SafeAreaView style={styles.page}>
      <GameHeader title={title} onExit={onExit} outcome={phase === "result" ? outcome : undefined} />
      {phase === "menu" ? (
        <ScrollView contentContainerStyle={styles.menu} bounces={false}>
          <View style={styles.intro}>
            <Batter motion={swing} />
            <Text style={styles.headline}>숨은 숫자를 맞혀요</Text>
            <Text style={styles.note}>자리까지 맞으면 S, 숫자만 맞으면 B</Text>
          </View>
          <View style={styles.difficulty}>
            {difficulties.map((option, index) => (
              <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: index === difficulty }}
                onPress={() => setDifficulty(index)} style={[styles.level, index === difficulty && styles.levelOn]}>
                <Text style={styles.levelLabel}>{option.label}</Text>
                <Text style={styles.small}>{option.digits}자리 · {option.attempts}회</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.note}>{presentBest ? formatMessage`최소 ${presentBest.guesses}회 · 최단 ${preciseClock(presentBest.time)}` : "아직 기록이 없어요"}</Text>
          <GameButton label="혼자 하기" onPress={() => begin("solo")} />
          <View style={styles.modeRow}>
            <View style={styles.mode}><GameButton label="연승 모드" onPress={() => begin("streak")} secondary /></View>
            <View style={styles.mode}><GameButton label="2인 대결" onPress={() => begin("duel")} secondary /></View>
          </View>
        </ScrollView>
      ) : inputPhase ? (
        <View style={styles.field}>
          {phase === "secret" ? (
            <View style={styles.secret}>
              <Text style={styles.headline}>{turn + 1}P의 비밀 숫자</Text>
              <Text style={styles.note}>상대가 맞힐 {configuration.digits}자리 숫자를 정해요.</Text>
            </View>
          ) : (
            <>
              <View style={styles.board}>
                <View>
                  <Text style={styles.boardLabel}>{duel ? `${turn + 1}P · ` : ""}남은 기회</Text>
                  <Text style={styles.boardNumber}>{configuration.attempts - active.guesses.length} / {configuration.attempts}</Text>
                </View>
                <Batter motion={swing} strikes={last?.strikes} />
                <View style={styles.time}>
                  <Text style={styles.boardLabel}>경과 시간</Text>
                  <Text style={styles.boardNumber}>{clock(elapsed)}</Text>
                </View>
              </View>
              <Text style={styles.note}>{mode === "streak" ? formatMessage`${streak}연승 · ${configuration.label} · 최고 ${records.streak ?? 0}연승` : formatMessage`${configuration.label} · ${configuration.digits}자리`}</Text>
              <ScrollView ref={history} style={styles.history} onContentSizeChange={() => history.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="always">
                {active.guesses.length === 0 && <Text style={styles.empty}>첫 공에 도전해요</Text>}
                {active.guesses.map((entry, index) => (
                  <View key={index} style={styles.guess}>
                    <Text style={styles.index}>#{index + 1}</Text>
                    <Text style={styles.guessNumber}>{entry.guess.split("").join(" ")}</Text>
                    <ScoreTag result={entry} />
                  </View>
                ))}
              </ScrollView>
              <View style={styles.memo}>
                <Text style={styles.memoLabel}>예상 번호</Text>
                <View style={styles.memoSlots}>
                  {active.notes.map((digit, index) => (
                    <Pressable key={index} accessibilityRole="button" accessibilityLabel={formatMessage`예상 ${index + 1}번 자리`}
                      accessibilityHint={digit ? formatMessage`메모한 숫자 ${digit}` : translate("빈칸")} accessibilityState={{ selected: noteIndex === index }}
                      onPress={() => setNoteIndex(index)} style={[styles.memoSlot, noteIndex === index && styles.memoActive]}>
                      <Text style={styles.memoDigit}>{digit || "–"}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </>
          )}
          <Slots values={draft} length={configuration.digits} concealed={phase === "secret"} />
          <View style={styles.keypad}>
            {Array.from({ length: 4 }, (_, row) => (
              <View key={row} style={styles.keyRow}>{keys.slice(row * 3, row * 3 + 3).map((key) => {
                const disabled = editingNote ? key === "delete" && !active.notes[noteIndex]
                  : key === "submit" ? draft.length !== configuration.digits
                    : key === "delete" ? draft.length === 0 : draft.includes(key) || draft.length === configuration.digits;
                const label = key === "submit" ? (editingNote ? "메모 완료" : "확인") : key === "delete" ? "지우기" : key;
                return <Pressable key={key} accessibilityRole="button" accessibilityLabel={translate(label)} disabled={disabled}
                  onPress={() => press(key)} style={({ pressed }) => [styles.key, key === "submit" && styles.submit, disabled && styles.disabled, pressed && styles.pressed]}>
                  <Text style={[styles.keyText, label === "메모 완료" && styles.memoDone]}>{key === "delete" ? "⌫" : label}</Text>
                </Pressable>;
              })}</View>
            ))}
          </View>
        </View>
      ) : phase === "pass" || phase === "secret-pass" ? (
        <View style={styles.center}>
          <MinMascot size={145} />
          <Text style={styles.headline}>{turn + 1}P에게 휴대폰을 건네요</Text>
          <GameButton label={phase === "secret-pass" ? "2P 숫자 정하기" : formatMessage`${turn + 1}P 추리 시작`}
            onPress={() => {
              if (phase === "secret-pass") {
                locked.current = false;
                setPhase("secret");
              } else beginTurn(turn, active.elapsed);
            }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.results} bounces={false}>
          <View style={styles.center}>
            <MinReaction outcome={outcome} size={150} />
            <Text accessibilityRole="header" style={styles.headline}>
              {duel ? battleResult === 0 ? "무승부!" : formatMessage`${battleResult > 0 ? 1 : 2}P 승리!`
                : record ? "신기록!" : active.won ? "홈런! 정답!" : "경기 종료"}
            </Text>
            {duel ? players.map((entry, index) => (
              <Text key={index} style={styles.note}>{index + 1}P · {entry.won ? formatMessage`${entry.guesses.length}회 · ${preciseClock(entry.elapsed)}` : "미완주"} · 정답 {entry.answer}</Text>
            )) : (
              <>
                <Slots values={active.answer} length={configuration.digits} />
                <Text style={styles.note}>{active.guesses.length}회 시도 · {preciseClock(active.elapsed)}{mode === "streak" ? formatMessage` · ${streak + Number(active.won)}연승` : ""}</Text>
              </>
            )}
          </View>
          <GameButton label={mode === "streak" && active.won ? "연승 이어가기" : "다시 하기"}
            onPress={() => begin(mode, mode === "streak" && active.won ? streak + 1 : 0)} />
          <GameButton label="모드 선택" onPress={() => setPhase("menu")} secondary />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background, width: "100%", maxWidth: 510, alignSelf: "center", paddingHorizontal: 16, paddingTop: 8 },
  menu: { flexGrow: 1, justifyContent: "center", gap: 9, paddingVertical: 12 },
  intro: { alignItems: "center", gap: 5, marginBottom: 8 },
  headline: { color: c.text, fontSize: 24, fontWeight: "900", textAlign: "center", letterSpacing: -.8 },
  note: { color: c.muted, fontWeight: "800", fontSize: 13, textAlign: "center" },
  small: { color: c.muted, fontSize: 10, fontWeight: "700" },
  difficulty: { flexDirection: "row", gap: 5 },
  level: { flex: 1, minHeight: 54, justifyContent: "center", alignItems: "center", backgroundColor: c.white, borderRadius: 11, borderWidth: 2, borderColor: c.line, gap: 3 },
  levelOn: { backgroundColor: c.yellowLight, borderColor: c.text },
  levelLabel: { color: c.text, fontSize: 15, fontWeight: "900" },
  modeRow: { flexDirection: "row", gap: 8 },
  mode: { flex: 1 },
  field: { flex: 1, paddingTop: 8, paddingBottom: 7, gap: 7 },
  board: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 18, borderWidth: 2, borderColor: c.text, backgroundColor: c.skyLight, paddingHorizontal: 13, minHeight: 70 },
  boardLabel: { color: c.muted, fontWeight: "800", fontSize: 12 },
  boardNumber: { color: c.text, fontSize: 24, fontWeight: "900", fontVariant: ["tabular-nums"] },
  time: { alignItems: "flex-end" },
  batter: { width: 69, height: 59, alignItems: "center", justifyContent: "center" },
  bat: { position: "absolute", right: -2, bottom: -2 },
  history: { flex: 1, minHeight: 70, borderRadius: 14, backgroundColor: c.white, borderWidth: 1.5, borderColor: c.line, paddingHorizontal: 10 },
  empty: { color: c.muted, fontSize: 13, textAlign: "center", paddingVertical: 16, fontWeight: "800" },
  guess: { flexDirection: "row", minHeight: 45, alignItems: "center", gap: 9, borderBottomWidth: 1, borderBottomColor: c.line },
  index: { color: c.muted, fontSize: 12, minWidth: 25, fontWeight: "800" },
  guessNumber: { flex: 1, color: c.text, fontSize: 21, fontWeight: "900", fontVariant: ["tabular-nums"] },
  tags: { flexDirection: "row", gap: 4 },
  tag: { color: c.text, minWidth: 35, paddingHorizontal: 5, paddingVertical: 4, borderRadius: 7, textAlign: "center", fontSize: 13, fontWeight: "900" },
  strikeTag: { backgroundColor: c.yellowLight },
  ballTag: { backgroundColor: c.green },
  outTag: { backgroundColor: c.pink },
  noOutTag: { backgroundColor: "#E8E7EA" },
  memo: { flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 45, gap: 9, backgroundColor: c.skyLight, borderRadius: 12, paddingHorizontal: 6 },
  memoLabel: { color: c.muted, fontSize: 12, fontWeight: "900" },
  memoSlots: { flexDirection: "row", gap: 4 },
  memoSlot: { width: 39, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: c.line, backgroundColor: c.white },
  memoActive: { borderColor: c.text, backgroundColor: c.yellowLight },
  memoDigit: { color: c.text, fontSize: 17, fontWeight: "900" },
  slots: { flexDirection: "row", justifyContent: "center", gap: 7 },
  slot: { width: "16%", maxWidth: 52, minHeight: 43, alignItems: "center", justifyContent: "center", backgroundColor: c.white, borderRadius: 11, borderWidth: 2, borderColor: c.line },
  filledSlot: { borderColor: c.text, backgroundColor: c.yellowLight },
  digit: { color: c.text, fontSize: 23, fontWeight: "900", fontVariant: ["tabular-nums"] },
  blank: { color: c.muted },
  keypad: { gap: 5 },
  keyRow: { flexDirection: "row", gap: 6 },
  key: { flex: 1, minHeight: 42, alignItems: "center", justifyContent: "center", backgroundColor: c.white, borderWidth: 1.5, borderBottomWidth: 3, borderColor: c.text, borderRadius: 11 },
  submit: { backgroundColor: c.primary },
  disabled: { opacity: .42 },
  keyText: { color: c.text, fontSize: 18, fontWeight: "900" },
  memoDone: { fontSize: 14 },
  pressed: { transform: [{ scale: .95 }] },
  secret: { flex: 1, justifyContent: "center", alignItems: "center", gap: 7 },
  center: { flexGrow: 1, justifyContent: "center", alignItems: "center", gap: 12, paddingVertical: 14 },
  results: { flexGrow: 1, paddingBottom: 10, gap: 8 },
});
