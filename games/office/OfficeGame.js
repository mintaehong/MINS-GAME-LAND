import { LocalizedText as Text, LocalizedAnimatedText, formatMessage, translate } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import Svg, { ClipPath, Defs, Ellipse, G, Image as SvgImage, Path, Rect } from "react-native-svg";
import GameButton from "../../GameButton";
import { colors as c } from "../../theme";
import { GameHeader, MinReaction, runReaction, gameUI } from "../../GameChrome";

const recordKey = "office-game.best";
const bossSheet = require("../../assets/mascot/min-boss.png");
const pointsKey = "office-game.best-points";
const shift = 30000;
const seconds = (ms) => (ms / 1000).toFixed(1);
const alertCooldown = 500;
const turnPadding = 60;
const closeWindow = 360;
const perfectWindow = 160;
const minimumRiskHold = 300;
const actions = [
  { id: "alert", label: "알림 확인", wait: 0, points: 2 },
  { id: "reply", label: "메시지 답장", wait: 700, points: 8 },
  { id: "video", label: "영상 보기", wait: 1500, points: 22 },
];
const scoreOf = (run) => Math.floor(run.phone / 100) / 10 + run.bonus;
const between = (min, max) => min + Math.random() * (max - min);
const watchTime = () => between(480, 1780);

function turnTiming(cycle) {
  const kind = Math.random();
  const pace = kind < .24 ? { away: [650, 1300], warning: [85, 125] }
    : kind < .72 ? { away: [1350, 2900], warning: [100, 160] }
      : { away: [3000, 4900], warning: [115, 185] };
  return {
    away: between(...pace.away),
    warning: turnPadding + Math.max(80, between(...pace.warning) - Math.min(35, cycle * 4)),
  };
}

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

function Boss({ state }) {
  const turning = state === "warning";
  const pose = state === "watch" || state === "caught" ? 2 : turning ? 1 : 0;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 226" accessible={false}>
      <Defs><ClipPath id="boss-pose"><Rect x="87" y="20" width="156" height="156" /></ClipPath></Defs>
      <Rect x="29" y="21" width="79" height="78" rx="8" fill={c.background} stroke={c.muted} strokeWidth="2" />
      <Path d="M69 22v75M30 61h77m-65 23 51-47" stroke={c.secondary} strokeWidth="3" />
      <Ellipse cx="164" cy="207" rx="133" ry="12" fill={c.secondary} />
      <G stroke={c.text} strokeWidth="2.8">
        <Rect x="211" y="112" width="66" height="39" rx="4" fill={c.secondary} />
        <Path d="M244 152v13m-15 0h30" strokeLinecap="round" />
      </G>
      <G clipPath="url(#boss-pose)">
        <SvgImage href={bossSheet} x={87 - pose * 156} y="20" width="468" height="156" preserveAspectRatio="none" />
      </G>
      <Rect x="24" y="166" width="272" height="16" rx="7" fill={c.primary} stroke={c.text} strokeWidth="2.8" />
      <Path d="M47 182v23m218-23v23" stroke={c.text} strokeWidth="7" strokeLinecap="round" />
      {turning && <Path d="M253 62v19m0 8v1m-14-24-5-7m34 9 6-7" stroke={c.muted} strokeWidth="4" strokeLinecap="round" />}
    </Svg>
  );
}

function Phone({ open, action }) {
  return (
    <Svg width={48} height={55} viewBox="0 0 48 55" accessible={false}>
      <Rect x="10" y="3" width="28" height="48" rx="7" fill={open ? c.background : c.secondary} stroke={c.text} strokeWidth="2.5" />
      <Path d={action === "video" ? "M19 20l11 7-11 7Z" : action === "reply" ? "M17 19h14v12h-8l-6 4zm3 5h8m-8 3h5" : "M24 20q-5 0-5 7l-2 3h14l-2-3q0-7-5-7zm-2 14h4"}
        fill="none" stroke={open ? c.text : c.muted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M21 9h6m-5 36h4" stroke={c.text} strokeWidth="2.5" strokeLinecap="round" />
    </Svg>
  );
}

export default function OfficeGame({ onExit }) {
  const [frame, setFrame] = useState({
    state: "ready", phase: "away", phone: 0, left: shift, holding: false, bonus: 0, task: null, last: null, nerve: 0,
  });
  const [best, setBest] = useState(null);
  const [bestPoints, setBestPoints] = useState(null);
  const [record, setRecord] = useState(false);
  const session = useRef(null);
  const retryBlocked = useRef(false);
  const heldPointer = useRef(null);
  const tick = useRef(null);
  const bonusMotion = useRef(new Animated.Value(1)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const success = useAudioPlayer(require("../../assets/audio/success.wav"));
  const miss = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const recordSound = useAudioPlayer(require("../../assets/audio/record.wav"));

  useEffect(() => {
    let active = true;
    AsyncStorage.multiGet([recordKey, pointsKey]).then((entries) => {
      if (!active) return;
      const saved = Number(entries[0][1]);
      const points = Number(entries[1][1]);
      setBest(Number.isSafeInteger(saved) && saved > 0 && saved <= shift ? saved : 0);
      setBestPoints(Number.isFinite(points) && points > 0 ? points : 0);
    }).catch(() => {
      if (!active) return;
      setBest(0);
      setBestPoints(0);
    });
    return () => {
      active = false;
      bonusMotion.stopAnimation();
    };
  }, [bonusMotion]);

  const playing = frame.state === "playing";
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => tick.current(performance.now()), 45);
    return () => clearInterval(timer);
  }, [playing]);

  function publish() {
    setFrame({ ...session.current });
  }

  function finish(state) {
    const run = session.current;
    retryBlocked.current = run.holding;
    run.state = state;
    run.holding = false;
    const stored = Math.round(run.phone / 100) * 100;
    const points = scoreOf(run);
    const improved = points > bestPoints;
    setRecord(improved);
    if (stored > best) {
      setBest(stored);
      AsyncStorage.setItem(recordKey, String(stored)).catch(() => {});
    }
    if (improved) {
      setBestPoints(points);
      AsyncStorage.setItem(pointsKey, String(points)).catch(() => {});
    }
    play(improved ? recordSound : state === "caught" ? miss : success);
    Haptics.notificationAsync(state === "caught" ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  function completeAction(run, action) {
    run.bonus += action.points;
    if (action.id === "alert") run.alertReadyAt = run.updated + alertCooldown;
    run.last = action;
    bonusMotion.stopAnimation();
    bonusMotion.setValue(0);
    Animated.timing(bonusMotion, { toValue: 1, duration: 500, useNativeDriver: true }).start();
    play(success);
    Haptics.selectionAsync().catch(() => {});
  }

  function sync(now) {
    const run = session.current;
    if (run?.state !== "playing") return;
    while (run.state === "playing") {
      const taskEnds = run.holding && run.task ? run.task.ends : Infinity;
      const until = Math.min(now, run.phaseEnds, run.ends, taskEnds);
      if (run.holding && run.phase !== "watch") run.phone += Math.max(0, until - run.updated);
      run.updated = until;
      run.left = Math.max(0, run.ends - until);
      if (until === run.ends) {
        finish("done");
        break;
      }
      if (until < run.phaseEnds) {
        if (until === taskEnds) {
          completeAction(run, run.task.action);
          run.task = { ...run.task, ends: taskEnds + run.task.interval };
          continue;
        }
        break;
      }
      if (run.phase === "away") {
        run.phase = "warning";
        run.phaseEnds += run.warningFor;
      } else if (run.phase === "warning") {
        run.phase = "watch";
        run.phaseEnds += watchTime();
        if (!run.closeThisCycle) run.nerve = 0;
        if (run.holding) finish("caught");
      } else {
        run.cycle++;
        run.phase = "away";
        run.last = null;
        run.closeThisCycle = false;
        const next = turnTiming(run.cycle);
        run.phaseEnds += next.away;
        run.warningFor = next.warning;
      }
    }
    publish();
  }
  tick.current = sync;

  function start() {
    if (bestPoints === null || retryBlocked.current || session.current?.state === "playing") return;
    const now = performance.now();
    const first = turnTiming(0);
    session.current = {
      state: "playing", phase: "away", phone: 0, left: shift, holding: false, cycle: 0, bonus: 0,
      task: null, last: null, alertReadyAt: now, nerve: 0, closeThisCycle: false, close: null, heldSince: now,
      updated: now, ends: now + shift, phaseEnds: now + first.away, warningFor: first.warning,
    };
    setRecord(false);
    play(tap);
    publish();
  }

  function beginAction(action) {
    const now = performance.now();
    sync(now);
    const run = session.current;
    if (run?.state !== "playing" || run.holding) return false;
    if (action.id === "alert" && now < run.alertReadyAt) return false;
    if (run.phase === "watch") {
      finish("caught");
    } else {
      run.holding = true;
      run.heldSince = now;
      const interval = action.wait || alertCooldown;
      run.task = { action, interval, ends: now + interval };
      run.last = null;
      if (action.wait === 0) completeAction(run, action);
      else {
        play(tap);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }
    }
    publish();
    return run.holding;
  }

  function releaseAction(id) {
    const now = performance.now();
    sync(now);
    const run = session.current;
    if (run?.state !== "playing" || run.task?.action.id !== id) return;
    const left = run.phaseEnds - now + (run.phase === "away" ? run.warningFor : 0);
    if (run.phase !== "watch" && left <= closeWindow && !run.closeThisCycle && now - run.heldSince >= minimumRiskHold) {
      run.nerve++;
      const points = (left <= perfectWindow ? 18 : 8) + Math.min(run.nerve - 1, 4) * 4;
      run.bonus += points;
      run.closeThisCycle = true;
      run.close = { points, combo: run.nerve, until: now + 950 };
      play(recordSound);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    run.holding = false;
    run.task = null;
    publish();
  }

  const caught = frame.state === "caught";
  const ended = caught || frame.state === "done";
  useCompletedGameAd(ended);
  const outcome = runReaction({
    record, success: !caught && scoreOf(frame) > 0, close: scoreOf(frame) > 0 && scoreOf(frame) >= bestPoints * .75,
  });
  const warning = playing && frame.phase === "warning";
  const watching = playing && frame.phase === "watch";
  const warningLeft = warning ? Math.max(0, frame.phaseEnds - frame.updated) : 0;
  const canScoreClose = warning && frame.holding && !frame.closeThisCycle &&
    frame.updated - frame.heldSince >= minimumRiskHold && warningLeft <= closeWindow;
  const recentClose = playing && frame.close && frame.updated < frame.close.until ? frame.close : null;
  const prompt = ended ? caught ? "들켰어요!" : "퇴근 성공!"
    : warning ? "상사가 돌아봐요!" : watching ? "지금은 숨겨요" : "상사가 딴 데를 봐요";
  const releasePointer = (event) => {
    if (heldPointer.current?.id !== event.pointerId) return;
    const action = heldPointer.current.action;
    heldPointer.current = null;
    releaseAction(action);
  };
  const retryHandlers = Platform.OS === "web" ? {
    onPointerDown: (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      if (!playing) retryBlocked.current = false;
    },
    onPointerUp: releasePointer,
    onPointerCancel: releasePointer,
    onKeyDown: () => { if (!playing) retryBlocked.current = false; },
  } : {};

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} scrollEnabled={ended} bounces={false}>
        <GameHeader title="월급 루팡" onExit={onExit} outcome={ended ? outcome : undefined}
          mood={warning ? "worry" : recentClose ? "cheer" : "play"} />
        <View style={styles.hud}>
          <Text style={styles.caption}>점수 <Text style={styles.value}>{scoreOf(frame).toFixed(1)}</Text></Text>
          <Text style={styles.caption}>폰 본 시간 <Text style={styles.value}>{seconds(frame.phone)}</Text>초</Text>
          <Text style={styles.caption}>남은 근무 <Text style={styles.value}>{Math.ceil(frame.left / 1000)}</Text>초</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.bar, { width: `${100 * frame.left / shift}%` }]} />
        </View>
        <View style={styles.stage}>
          {ended ? <MinReaction size={176} outcome={outcome} /> : <View style={[styles.office, warning && styles.warning, watching && styles.watch]}>
            <Boss state={caught ? "caught" : frame.phase} />
            {playing && frame.last && <LocalizedAnimatedText pointerEvents="none" style={[styles.bonus, {
              opacity: bonusMotion.interpolate({ inputRange: [0, .55, 1], outputRange: [1, 1, 0] }),
              transform: [{ translateY: bonusMotion.interpolate({ inputRange: [0, 1], outputRange: [0, -22] }) }],
            }]}>+{frame.last.points}점</LocalizedAnimatedText>}
          </View>}
          <View style={styles.riskSlot}>
            {recentClose ? <View style={styles.closeRow}>
              <MinReaction outcome="success" size={46} />
              <Text accessibilityLiveRegion="polite" style={styles.closeLabel}>
                아슬아슬 +{recentClose.points}점 · 눈치 콤보 {recentClose.combo}
              </Text>
            </View> : warning && (
              <View style={styles.risk}>
                <View style={styles.riskTrack}><View style={[styles.riskBar, {
                  width: `${100 * warningLeft / frame.warningFor}%`,
                  backgroundColor: canScoreClose && warningLeft <= perfectWindow ? c.text : c.primary,
                }]} /></View>
                <Text style={styles.riskLabel}>{canScoreClose
                  ? (warningLeft <= perfectWindow ? "지금 떼면 큰 보너스!" : "지금 떼면 보너스!")
                  : "상사가 돌아보는 중"}</Text>
              </View>
            )}
          </View>
          <Text accessibilityLiveRegion="polite" style={styles.prompt}>
            {frame.state === "ready" ? "딴짓한 시간을 기록해요" : ended && record ? "신기록!" : prompt}
          </Text>
          {ended && record && <Text style={styles.caption}>{prompt}</Text>}
          <Text style={styles.caption}>{ended ? formatMessage`최고 ${bestPoints.toFixed(1)}점 · 최장 ${seconds(best ?? 0)}초`
            : frame.state === "ready" ? "들키기 직전에 숨기면 아슬아슬 보너스!"
              : warning ? "돌아보기 전에 손을 떼요" : watching ? "시선이 돌아갈 때까지 기다려요"
                : frame.holding ? formatMessage`${frame.task.action.label} 반복 중`
                  : "상사가 돌아보기 전에 폰을 숨겨요"}</Text>
        </View>
        <View {...retryHandlers}
          onTouchStart={Platform.OS === "web" ? undefined : () => { if (!playing) retryBlocked.current = false; }}>
          {playing ? (
            <View style={styles.actions}>
              {actions.map((action) => {
                const task = frame.task?.action.id === action.id ? frame.task : null;
                const cooldown = action.id === "alert" && !task ? Math.max(0, frame.alertReadyAt - frame.updated) : 0;
                const progress = task ? Math.max(0, Math.min(1, 1 - (task.ends - frame.updated) / task.interval)) : 0;
                return (
                  <Pressable key={action.id} accessibilityRole="button" accessibilityLabel={translate(action.label)}
                    disabled={cooldown > 0}
                    onPressIn={Platform.OS === "web" ? undefined : () => beginAction(action)}
                    onPressOut={Platform.OS === "web" ? undefined : () => releaseAction(action.id)}
                    onPointerDown={Platform.OS === "web" ? (event) => {
                      if (!event.isPrimary || event.button !== 0) return;
                      if (beginAction(action)) {
                        heldPointer.current = { id: event.pointerId, action: action.id };
                        event.currentTarget.setPointerCapture(event.pointerId);
                      }
                    } : undefined}
                    style={({ pressed }) => [styles.action, task && styles.holding, cooldown > 0 && styles.cooldown,
                      pressed && styles.pressed, Platform.OS === "web" && styles.webHold]}>
                    <View pointerEvents="none" style={styles.actionContent}>
                      <Phone open={!!task} action={action.id} />
                      <Text style={styles.holdLabel}>{action.label}</Text>
                      <Text style={styles.actionDetail}>
                        {cooldown > 0 ? formatMessage`대기 ${seconds(Math.ceil(cooldown / 100) * 100)}초`
                          : formatMessage`+${action.points}점 · ${action.wait ? formatMessage`${seconds(action.wait)}초` : "즉시"}`}
                      </Text>
                      <View style={styles.actionTrack}>
                        <View style={[styles.actionBar, { width: `${100 * (cooldown > 0 ? 1 - cooldown / alertCooldown : progress)}%` }]} />
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : <GameButton label={ended ? "다시 하기" : "시작"} onPress={start} />}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 480, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 10, gap: 10 },
  hud: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  caption: { ...gameUI.caption, textAlign: "center" },
  value: { ...gameUI.number, fontSize: 23 },
  track: { ...gameUI.track },
  bar: { height: 7, backgroundColor: c.primary },
  stage: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 10 },
  office: { ...gameUI.arena, width: "100%", maxWidth: 360, aspectRatio: 1.42, backgroundColor: c.surface, borderWidth: 2, borderColor: c.surface, borderRadius: 28 },
  warning: { borderColor: c.text, backgroundColor: c.yellowLight },
  watch: { backgroundColor: c.pink, borderColor: c.text },
  prompt: { color: c.text, fontSize: 24, fontWeight: "900", textAlign: "center" },
  actions: { flexDirection: "row", gap: 6 },
  action: { flex: 1, minHeight: 115, alignItems: "center", justifyContent: "center", backgroundColor: c.primary, borderWidth: 2, borderBottomWidth: 4, borderColor: c.text, borderRadius: 14, padding: 5 },
  holding: { backgroundColor: c.secondary },
  cooldown: { opacity: .57 },
  bonus: { position: "absolute", top: "13%", right: "13%", color: c.text, fontSize: 25, fontWeight: "900" },
  riskSlot: { minHeight: 38, width: "100%", alignItems: "center", justifyContent: "center" },
  risk: { width: "70%", gap: 4 },
  riskTrack: { height: 7, borderRadius: 4, backgroundColor: c.surface, overflow: "hidden" },
  riskBar: { height: 7, borderRadius: 4 },
  riskLabel: { color: c.muted, fontSize: 12, fontWeight: "900", textAlign: "center" },
  closeLabel: { color: c.text, backgroundColor: c.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, fontSize: 14, fontWeight: "900" },
  closeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  pressed: gameUI.press,
  actionContent: { alignItems: "center", gap: 2, width: "100%" },
  holdLabel: { color: c.text, fontSize: 13, fontWeight: "900", textAlign: "center" },
  actionDetail: { color: c.muted, fontSize: 11, fontWeight: "800", textAlign: "center" },
  actionTrack: { width: "80%", height: 4, backgroundColor: c.surface, borderRadius: 3, overflow: "hidden", marginTop: 3 },
  actionBar: { height: 4, borderRadius: 3, backgroundColor: c.text },
  webHold: { touchAction: "none" },
});
