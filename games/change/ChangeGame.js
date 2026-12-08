import { LocalizedText as Text, formatMessage, translate, LocalizedAnimatedText } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import GameButton from "../../GameButton";
import { colors as c } from "../../theme";
import { GameHeader, MinReaction, runReaction, gameUI } from "../../GameChrome";

const recordKey = "change-game.best";
const denominations = [100, 500, 1000, 5000, 10000];
const items = [
  { name: "딸기우유", icon: "M26 25 36 13h25l10 12v50H26zm0 0h45m-10 0v50" },
  { name: "소금빵", icon: "M15 57q5-27 33-28t33 28q-10 12-32 12T15 57zm16-20 9 13m6-18 7 15m7-14 5 13" },
  { name: "자몽주스", icon: "M25 27h46L64 75H32zm-3 0h52m-25 13 5-23 12-7m-36 42h36" },
  { name: "조각케이크", icon: "M18 52 60 28l18 24v21H18zm0 0h60m-60 10h60m-20-35q-8-9 1-13 8 4 1 13" },
];
const won = (amount) => formatMessage`${amount.toLocaleString("ko-KR")}원`;

function countMoney(amount, omitted) {
  let count = 0;
  for (let index = denominations.length - 1; index >= 0; index--) {
    const value = denominations[index];
    if (value === omitted) continue;
    count += Math.floor(amount / value);
    amount %= value;
  }
  return amount === 0 ? count : Infinity;
}

function createCustomer(score, number) {
  const priceCeiling = Math.min(142, 19 + score * 7);
  let price = (6 + Math.floor(Math.random() * (priceCeiling - 5))) * 100;
  const bills = [2000, 3000, 5000, 10000, 15000, 20000].filter((amount) => amount > price);
  const paid = bills[Math.floor(Math.random() * Math.min(bills.length, score >= 5 ? 3 : 2))];
  const item = items[Math.floor(Math.random() * items.length)];
  let missing = null;
  if (number % 4 === 0) {
    const change = paid - price;
    const normalCount = countMoney(change);
    const choices = denominations.filter((value) => {
      const alternative = countMoney(change, value);
      return alternative > normalCount && alternative <= 12;
    });
    missing = choices[Math.floor(Math.random() * choices.length)];
    if (missing === undefined) {
      missing = 500;
      price = paid - (Math.floor(change / 1000) * 1000 + 500);
    }
  }
  const waveIndex = (number - 5) % 5;
  const rush = number >= 5 && waveIndex < 3 ? waveIndex + 1 : 0;
  const limit = Math.max(3000, 8000 - score * 550);
  return { number, price, paid, item, limit, missing, rush };
}

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

function ItemArt({ item, size = 83 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96" accessible={false}>
      <Circle cx="48" cy="48" r="43" fill={c.secondary} />
      <Path d={item.icon} fill={c.primary} stroke={c.text} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function MoneyButton({ value, disabled, missing, onPress }) {
  const coin = value < 1000;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={translate(missing ? formatMessage`${won(value)} 없음` : won(value))}
      disabled={disabled || missing} onPress={onPress}
      style={({ pressed }) => [styles.money, missing && styles.missingMoney, pressed && styles.pressed]}>
      <Svg width={50} height={31} viewBox="0 0 50 31" accessible={false}>
        {coin ? (
          <>
            <Circle cx="25" cy="15.5" r="13" fill={c.primary} stroke={c.text} strokeWidth="1.5" />
            <Circle cx="25" cy="15.5" r="8.5" fill={value === 100 ? c.surface : c.background} stroke={c.text} strokeWidth="1" />
          </>
        ) : (
          <>
            <Rect x="3" y="5" width="44" height="21" rx="3" fill={value === 1000 ? c.secondary : value === 5000 ? c.primary : c.background} stroke={c.text} strokeWidth="1.5" />
            <Circle cx="25" cy="15.5" r="5" fill={c.surface} stroke={c.text} strokeWidth="1.1" />
            <Path d="M8 12h5m-5 6h5m24-6h5m-5 6h5" stroke={c.text} strokeWidth="1.1" strokeLinecap="round" />
          </>
        )}
      </Svg>
      <Text style={[styles.moneyLabel, missing && styles.missingLabel]}>{won(value)}</Text>
    </Pressable>
  );
}

export default function ChangeGame({ onExit }) {
  const [customer, setCustomer] = useState(null);
  const [picked, setPicked] = useState([]);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(null);
  const [newBest, setNewBest] = useState(false);
  const [lives, setLives] = useState(3);
  const [remaining, setRemaining] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [recovered, setRecovered] = useState(false);
  const [queue, setQueue] = useState([]);
  const [rushMessage, setRushMessage] = useState("");
  const deadline = useRef(null);
  const reaction = useRef(new Animated.Value(0)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const success = useAudioPlayer(require("../../assets/audio/close.wav"));
  const failure = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const record = useAudioPlayer(require("../../assets/audio/record.wav"));
  const selected = picked.reduce((sum, value) => sum + value, 0);
  const done = lives === 0;
  useCompletedGameAd(done);
  const active = customer !== null && feedback === null && !done;
  const inRush = queue.length > 0;
  const budget = inRush ? rushBudget(queue[0].customer) : customer?.limit;
  const outcome = runReaction({ record: newBest, close: score > 0 && score >= best * .75 });

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(recordKey).then((value) => {
      const stored = Number(value);
      if (mounted) setBest(Number.isSafeInteger(stored) && stored > 0 ? stored : 0);
    }).catch(() => { if (mounted) setBest(0); });
    return () => { mounted = false; };
  }, []);

  function serve(nextScore, number) {
    const next = createCustomer(nextScore, number);
    const arrivals = next.rush === 1
      ? [next, createCustomer(nextScore, number + 1), createCustomer(nextScore, number + 2)]
      : [];
    const limit = arrivals.length ? rushBudget(next) : next.limit;
    deadline.current = performance.now() + limit;
    setQueue(arrivals.map((order) => ({ customer: order, picked: [], status: "waiting" })));
    setRushMessage("");
    setCustomer(next);
    setPicked([]);
    setRemaining(limit);
    setFeedback(null);
    setRecovered(false);
  }

  function start() {
    if (best === null || deadline.current !== null) return;
    setScore(0);
    setLives(3);
    setNewBest(false);
    play(tap);
    serve(0, 1);
  }

  function settle(reply) {
    if (deadline.current === null) return;
    const expired = performance.now() >= deadline.current;
    if (reply === "timeout" && !expired) return;
    const correct = !expired && selected === customer.paid - customer.price;
    if (inRush) {
      settleRush(correct, expired);
      return;
    }
    deadline.current = null;
    if (correct) {
      setScore(score + 1);
      setFeedback("정확해요!");
      play(success);
      Haptics.selectionAsync().catch(() => {});
    } else {
      setLives(lives - 1);
      setFeedback(expired ? "시간 초과!" : "금액이 달라요!");
      if (expired) setRemaining(0);
      const high = lives === 1 && score > best;
      play(high ? record : failure);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      if (high) {
        setNewBest(true);
        setBest(score);
        AsyncStorage.setItem(recordKey, String(score)).catch(() => {});
      }
    }
  }

  function settleRush(correct, expired) {
    const updated = queue.map((entry) => {
      if (entry.status !== "waiting") return entry;
      if (expired) return { ...entry, status: "missed" };
      if (entry.customer.number !== customer.number) return entry;
      return { ...entry, status: correct ? "served" : "missed" };
    });
    const next = updated.find((entry) => entry.status === "waiting");
    const cleared = updated.every((entry) => entry.status === "served");
    const recover = cleared && lives < 3;
    const nextLives = lives + (correct ? Number(recover) : -1);
    const nextScore = score + Number(correct);
    const ending = !next || nextLives === 0;
    const message = expired ? "러시아워 시간 초과!" : correct ? "정확해요!" : formatMessage`금액이 달라요! 정답 ${won(customer.paid - customer.price)}`;

    setQueue(updated);
    setScore(nextScore);
    setLives(nextLives);
    setRecovered(recover);
    const high = nextLives === 0 && nextScore > best;
    if (high) {
      setNewBest(true);
      setBest(nextScore);
      AsyncStorage.setItem(recordKey, String(nextScore)).catch(() => {});
    }
    if (correct) {
      play(recover ? record : success);
      Haptics.selectionAsync().catch(() => {});
    } else {
      play(high ? record : failure);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
    if (ending) {
      deadline.current = null;
      setFeedback(cleared ? "러시아워 성공!" : expired ? message : "러시아워 종료");
      if (expired) setRemaining(0);
      return;
    }
    setRushMessage(message);
    setCustomer(next.customer);
    setPicked(next.picked);
  }

  function selectOrder(entry) {
    if (!active || entry.status !== "waiting" || entry.customer.number === customer.number) return;
    setQueue((previous) => previous.map((order) => order.customer.number === customer.number ? { ...order, picked } : order));
    setCustomer(entry.customer);
    setPicked(entry.picked);
    setRushMessage("");
    play(tap);
  }

  const settleRef = useRef(settle);
  settleRef.current = settle;

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (deadline.current === null) return;
      const left = Math.max(0, deadline.current - performance.now());
      setRemaining(left);
      if (left === 0) settleRef.current("timeout");
    }, 65);
    return () => clearInterval(timer);
  }, [active, customer]);

  useEffect(() => {
    if (!feedback || done) return;
    reaction.setValue(0);
    const animation = Animated.timing(reaction, { toValue: 1, duration: 300, useNativeDriver: true });
    animation.start();
    const nextNumber = inRush ? queue.at(-1).customer.number + 1 : customer.number + 1;
    const timeout = setTimeout(() => serve(score, nextNumber), recovered ? 1050 : feedback === "정확해요!" ? 580 : 950);
    return () => {
      animation.stop();
      clearTimeout(timeout);
    };
  }, [feedback, done, score, reaction, customer, recovered, inRush, queue]);

  function add(value) {
    if (deadline.current === null || customer.missing === value) return;
    if (performance.now() >= deadline.current) {
      settle("timeout");
      return;
    }
    setPicked((previous) => [...previous, value]);
    play(tap);
    Haptics.selectionAsync().catch(() => {});
  }

  function undo() {
    if (deadline.current === null || picked.length === 0) return;
    setPicked((previous) => previous.slice(0, -1));
    play(tap);
  }

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} bounces={false}>
        <GameHeader title="거스름돈 주세요" onExit={onExit} outcome={done ? outcome : feedback === "정확해요!" ? "success" : undefined} />
        {customer === null ? (
          <>
            <View style={styles.intro}>
              <ItemArt item={items[0]} size={142} />
              <Text style={styles.headline}>계산대를 맡아 주세요</Text>
              <Text style={styles.caption}>동전과 지폐를 골라 정확한 금액을 돌려줘요.</Text>
              <Text style={styles.caption}>최고 기록 {best ?? "–"}명</Text>
            </View>
            <GameButton label="시작" onPress={start} />
          </>
        ) : done ? (
          <>
            <View style={styles.intro}>
              <MinReaction size={150} outcome={outcome} />
              <Text style={styles.headline}>{newBest ? "신기록!" : "영업 종료"}</Text>
              <Text style={styles.total}>{score}명</Text>
              <Text style={styles.caption}>최고 기록 {best}명</Text>
              <Text style={styles.caption}>{inRush ? feedback : formatMessage`${feedback} 정답은 ${won(customer.paid - customer.price)}`}</Text>
            </View>
            <GameButton label="다시 하기" onPress={start} />
          </>
        ) : (
          <>
            <View style={styles.hud}>
              <Text style={styles.caption}>응대 <Text style={styles.hudValue}>{score}</Text>명</Text>
              <Text style={styles.caption}>기회 <Text style={styles.hudValue}>{lives}</Text></Text>
              <Text style={styles.caption}>시간 <Text style={styles.hudValue}>{Math.ceil(remaining / 1000)}</Text>초</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.bar, { width: `${100 * remaining / budget}%` }, remaining <= 3000 && styles.urgent]} />
            </View>
            {(customer.rush > 0 || customer.missing !== null) && (
              <View style={styles.events}>
                {inRush && <Text style={[styles.event, styles.rush]}>러시아워 · {queue.filter((entry) => entry.status === "waiting").length}명 대기</Text>}
                {customer.missing !== null && <Text style={styles.event}>지갑 부족 · {won(customer.missing)} 없음</Text>}
              </View>
            )}
            {inRush && (
              <View style={styles.queue}>
                {queue.map((entry, index) => (
                  <Pressable key={entry.customer.number} accessibilityRole="button"
                    accessibilityLabel={formatMessage`손님 ${index + 1}`}
                    accessibilityState={{ selected: entry.customer.number === customer.number }}
                    disabled={!active || entry.status !== "waiting"} onPress={() => selectOrder(entry)}
                    style={[styles.order, entry.customer.number === customer.number && styles.selectedOrder, entry.status !== "waiting" && styles.closedOrder]}>
                    <Text style={styles.orderTitle}>손님 {index + 1}</Text>
                    <Text style={styles.orderInfo}>{entry.status === "served" ? "응대 완료" : entry.status === "missed" ? "놓침" : `${won(entry.customer.price)} / ${won(entry.customer.paid)}`}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <Animated.View style={[styles.counter, feedback && feedback !== "정확해요!" && feedback !== "러시아워 성공!" && {
              transform: [{ translateX: reaction.interpolate({ inputRange: [0, .2, .4, .65, 1], outputRange: [0, -6, 5, -3, 0] }) }],
            }]}>
              <ItemArt item={customer.item} />
              {feedback === "정확해요!" && <View pointerEvents="none" style={styles.reactionBadge}>
                <MinReaction outcome="success" size={61} />
              </View>}
              {feedback === "정확해요!" && <LocalizedAnimatedText style={[styles.bonus, {
                transform: [{ translateY: reaction.interpolate({ inputRange: [0, 1], outputRange: [8, -10] }) }],
              }]}>+1</LocalizedAnimatedText>}
              <Text style={styles.item}>{customer.item.name}</Text>
              <View style={styles.ticket}>
                <View style={styles.amount}><Text style={styles.caption}>가격</Text><Text style={styles.amountValue}>{won(customer.price)}</Text></View>
                <View style={styles.amount}><Text style={styles.caption}>받은 돈</Text><Text style={styles.amountValue}>{won(customer.paid)}</Text></View>
              </View>
            </Animated.View>
            <View style={styles.wallet}>
              <View style={styles.changeRow}>
                <Text style={styles.caption}>거슬러 줄 돈</Text>
                <Text style={styles.total}>{won(selected)}</Text>
                <Pressable accessibilityRole="button" disabled={!active || picked.length === 0} onPress={undo} style={styles.undo}>
                  <Text style={styles.undoText}>하나 빼기</Text>
                </Pressable>
              </View>
              <View style={styles.moneyRow}>
                {denominations.map((value) => <MoneyButton key={value} value={value} disabled={!active} missing={customer.missing === value} onPress={() => add(value)} />)}
              </View>
              <Text accessibilityLiveRegion="polite" style={styles.feedback}>
                {recovered ? "러시아워 성공! 기회 +1" : inRush ? (feedback ?? (rushMessage || "응대할 손님을 골라요")) : feedback === null ? "동전과 지폐를 골라요" : feedback === "정확해요!" ? feedback : formatMessage`${feedback} 정답 ${won(customer.paid - customer.price)}`}
              </Text>
              {active && <GameButton label="거스름돈 주기" onPress={() => settle("submit")} />}
              {!active && <View style={styles.actionSpacer} />}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function rushBudget(customer) {
  return Math.round(customer.limit * 2.4);
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 490, alignSelf: "center", paddingHorizontal: 18, paddingTop: 8, paddingBottom: 14, gap: 10 },
  intro: { flex: 1, minHeight: 250, gap: 10, alignItems: "center", justifyContent: "center" },
  headline: { color: c.text, fontSize: 27, fontWeight: "900" },
  hud: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", marginTop: 4 },
  caption: { ...gameUI.caption },
  hudValue: { ...gameUI.number, fontSize: 18 },
  track: { ...gameUI.track },
  bar: { height: 8, backgroundColor: c.primary, borderRadius: 5 },
  urgent: { backgroundColor: c.red },
  events: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  event: { color: c.text, fontSize: 12, fontWeight: "900", paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9, backgroundColor: c.purpleLight },
  rush: { backgroundColor: c.primary },
  queue: { flexDirection: "row", gap: 5 },
  order: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: c.surface, padding: 4 },
  selectedOrder: { borderWidth: 1.5, borderColor: c.text, backgroundColor: c.secondary },
  closedOrder: { opacity: .55 },
  orderTitle: { color: c.text, fontSize: 12, fontWeight: "900" },
  orderInfo: { color: c.muted, fontSize: 10, fontWeight: "700", textAlign: "center" },
  counter: { flexGrow: 1, minHeight: 171, alignItems: "center", justifyContent: "center", paddingVertical: 10, gap: 5, backgroundColor: c.surface, borderRadius: 24 },
  item: { color: c.text, fontSize: 17, fontWeight: "900" },
  bonus: { position: "absolute", right: "20%", top: "25%", color: c.text, fontSize: 23, fontWeight: "900" },
  reactionBadge: { position: "absolute", left: "12%", top: "12%" },
  ticket: { flexDirection: "row", justifyContent: "space-evenly", width: "100%", paddingBottom: 7 },
  amount: { alignItems: "center", gap: 4 },
  amountValue: { color: c.text, fontSize: 24, fontWeight: "900", fontVariant: ["tabular-nums"] },
  wallet: { gap: 11 },
  changeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 5 },
  total: { color: c.text, fontSize: 27, fontWeight: "900", fontVariant: ["tabular-nums"] },
  undo: { minHeight: 44, justifyContent: "center", paddingHorizontal: 7 },
  undoText: { color: c.muted, fontSize: 13, fontWeight: "900" },
  moneyRow: { flexDirection: "row", gap: 4 },
  money: { flex: 1, minHeight: 62, justifyContent: "center", alignItems: "center", gap: 3, backgroundColor: c.surface, borderRadius: 10 },
  moneyLabel: { color: c.text, fontSize: 11, fontWeight: "900" },
  missingMoney: { opacity: .43 },
  missingLabel: { textDecorationLine: "line-through" },
  feedback: { minHeight: 20, textAlign: "center", color: c.muted, fontWeight: "800", fontSize: 13 },
  pressed: gameUI.press,
  actionSpacer: { height: 58 },
});
