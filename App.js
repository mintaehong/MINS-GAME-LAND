import { LocalizedText as Text, deviceLanguage, setLanguage, translate } from "./localization";
import React, { useEffect, useRef, useState } from "react";
import { Animated, BackHandler, Modal, Pressable, StatusBar, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocales } from "expo-localization";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { games } from "./games";
import { GameIcon } from "./GameArt";
import { MinMascot } from "./GameChrome";
import TimingGame from "./TimingGame";
import ColorGame from "./ColorGame";
import PuppyStackGame from "./PuppyStackGame";
import MatchGame from "./MatchGame";
import ChangeGame from "./ChangeGame";
import MemoryGame from "./MemoryGame";
import FridgeGame from "./FridgeGame";
import SignalGame from "./SignalGame";
import BridgeGame from "./BridgeGame";
import SliceGame from "./SliceGame";
import OfficeGame from "./OfficeGame";
import CountGame from "./CountGame";
import NumberBaseballGame from "./NumberBaseballGame";
import HomeAdBanner from "./HomeAdBanner";
import GameButton from "./GameButton";
import { startGameAds } from "./gameAds";
import { colors as c, gameTones } from "./theme";

const gameScreens = {
  timing: TimingGame, colors: ColorGame, puppy: PuppyStackGame, match: MatchGame, change: ChangeGame,
  memory: MemoryGame, fridge: FridgeGame, signal: SignalGame, bridge: BridgeGame, slice: SliceGame, office: OfficeGame,
  count: CountGame, numberBaseball: NumberBaseballGame,
};

const languageKey = "settings.language";
const languageOptions = [
  { value: "system", label: "기기 언어" },
  { value: "ko", label: "한국어" },
  { value: "en", label: "English" },
];

function LanguageSettings({ visible, preference, onSelect, onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.settingsOverlay}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={onClose} />
        <View style={styles.settingsPanel} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.sectionTitle}>설정</Text>
          <Text style={styles.settingsLabel}>언어</Text>
          {languageOptions.map(({ value, label }) => {
            const selected = value === preference;
            return (
              <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: selected }}
                onPress={() => onSelect(value)}
                style={({ pressed }) => [styles.languageOption, selected && styles.languageSelected, pressed && styles.pressed]}>
                <Text style={styles.languageLabel}>{label}</Text>
                {selected && <Text accessible={false} style={styles.languageLabel}>✓</Text>}
              </Pressable>
            );
          })}
          <GameButton label="닫기" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function SkyScenery() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 390 245" preserveAspectRatio="none" accessible={false}>
        <Path d="M8 71c0-7 7-12 14-12 2-13 12-20 23-19 10 0 19 6 21 14 12-2 20 4 20 12 0 8-7 11-16 11H21C13 77 8 75 8 71Zm255-32c0-6 6-11 13-11 2-10 10-16 20-16 10 0 16 4 19 11 10-2 17 4 17 11 0 6-5 10-12 10h-45c-9 0-12-2-12-5Z" fill={c.white} opacity=".77" />
        <Path d="M0 219q52-53 115-18 44-24 91 6 52-60 105-19 42-26 79 5v52H0Z" fill={c.green} />
        <Path d="M0 233q69-36 133-8 54-15 103 2 65-30 154-10v28H0Z" fill="#91D28A" />
        <Path d="M348 66l3 9 9 3-9 3-3 9-3-9-9-3 9-3zm-166 77 2 7 7 2-7 2-2 7-2-7-7-2 7-2Z" fill={c.primary} stroke={c.text} strokeWidth="1.5" strokeLinejoin="round" />
        <Circle cx="365" cy="118" r="4" fill={c.white} />
        <Circle cx="184" cy="55" r="3" fill={c.white} />
      </Svg>
    </View>
  );
}

function Home({ preference, onSelectLanguage }) {
  const { width } = useWindowDimensions();
  const [activeGame, setActiveGame] = useState(null);
  const [search, setSearch] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const entrance = useRef(new Animated.Value(0)).current;
  const scroll = useRef(new Animated.Value(0)).current;
  const GameScreen = gameScreens[activeGame];

  useEffect(() => {
    const animation = Animated.spring(entrance, { toValue: 1, speed: 15, bounciness: 5, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [entrance]);

  useEffect(() => {
    if (!activeGame) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setActiveGame(null);
      return true;
    });
    return () => back.remove();
  }, [activeGame]);

  if (GameScreen) return <GameScreen onExit={() => setActiveGame(null)} />;

  const query = search.trim().toLowerCase();
  const matches = games.filter(({ title, category }) =>
    [title, category, translate(title), translate(category)].some((value) => value.toLowerCase().includes(query))
  );

  return (
    <SafeAreaView style={styles.homeSafe}>
      <Animated.FlatList
        style={styles.page}
        data={matches}
        numColumns={3}
        keyExtractor={(game) => game.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], { useNativeDriver: true })}
        scrollEventThrottle={16}
        ListHeaderComponent={
          <>
            <View style={styles.banner}>
              <SkyScenery />
              <Pressable accessibilityRole="button" accessibilityLabel={translate("설정")}
                onPress={() => setSettingsOpen(true)}
                style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}>
                <Svg width={23} height={23} viewBox="0 0 24 24" accessible={false}>
                  <Path d="m10 3-.6 2.2-1.7 1-2.2-.6-2 3.5L5 10.7v2.6l-1.5 1.6 2 3.5 2.2-.6 1.7 1 .6 2.2h4l.6-2.2 1.7-1 2.2.6 2-3.5-1.5-1.6v-2.6l1.5-1.6-2-3.5-2.2.6-1.7-1L14 3Z"
                    fill="none" stroke={c.text} strokeWidth={1.8} strokeLinejoin="round" />
                  <Circle cx="12" cy="12" r="3" fill="none" stroke={c.text} strokeWidth={1.8} />
                </Svg>
              </Pressable>
              <View style={styles.brand}>
                <Text accessibilityRole="header" accessibilityLabel={translate("민이게임천국")} style={[styles.title, styles.titleAccent]}>민이</Text>
                <Text style={styles.title}>게임천국</Text>
                <Text style={styles.kicker}>MIN’S GAME LAND</Text>
              </View>
              <Animated.View pointerEvents="none" style={[styles.art, {
                opacity: entrance,
                transform: [
                  { translateY: scroll.interpolate({ inputRange: [0, 240], outputRange: [0, 30], extrapolate: "clamp" }) },
                  { scale: entrance.interpolate({ inputRange: [0, 1], outputRange: [.86, 1] }) },
                ],
              }]}>
                <MinMascot size={Math.min(216, Math.max(154, width * .51))} />
              </Animated.View>
            </View>
            <View style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>미니게임</Text>
              <TextInput accessibilityLabel={translate("게임 검색")} placeholder={translate("게임 검색")} placeholderTextColor={c.muted}
                value={search} onChangeText={setSearch} returnKeyType="search" style={styles.search} />
            </View>
          </>
        }
        renderItem={({ item }) => {
          const playable = Boolean(gameScreens[item.id]);
          return (
            <Pressable disabled={!playable} accessibilityRole={playable ? "button" : undefined}
              accessibilityLabel={translate(item.title) + translate(playable ? " 플레이" : " 준비 중")}
              onPress={() => setActiveGame(item.id)}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
              <View style={[styles.icon, { backgroundColor: gameTones[item.icon] }]}><GameIcon kind={item.icon} size={52} /></View>
              <Text style={styles.gameTitle}>{item.title}</Text>
              <Text style={styles.gameStatus}>{playable ? item.category : "준비 중"}</Text>
            </Pressable>
          );
        }}
        ListEmptyComponent={<Text style={styles.empty}>검색 결과가 없어요.</Text>}
      />
      <HomeAdBanner />
      <LanguageSettings visible={settingsOpen} preference={preference}
        onSelect={(value) => { setSearch(""); onSelectLanguage(value); }} onClose={() => setSettingsOpen(false)} />
    </SafeAreaView>
  );
}

export default function App() {
  const locales = useLocales();
  const [preference, setPreference] = useState(null);

  useEffect(startGameAds, []);
  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(languageKey).catch(() => null).then((stored) => {
      if (mounted) setPreference(stored === "ko" || stored === "en" ? stored : "system");
    });
    return () => { mounted = false; };
  }, []);

  function selectLanguage(value) {
    setPreference(value);
    AsyncStorage.setItem(languageKey, value).catch(() => {});
  }

  setLanguage(preference === "ko" || preference === "en" ? preference : deviceLanguage(locales));
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      {preference === null ? <View style={styles.homeSafe} /> : <Home preference={preference} onSelectLanguage={selectLanguage} />}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  homeSafe: { flex: 1, backgroundColor: c.sky },
  page: { flex: 1, backgroundColor: c.background },
  list: { width: "100%", maxWidth: 580, alignSelf: "center", paddingHorizontal: 20, paddingBottom: 24 },
  banner: { minHeight: 237, justifyContent: "center", backgroundColor: c.sky, marginHorizontal: -20, overflow: "hidden", borderBottomWidth: 2, borderBottomColor: c.text },
  brand: { paddingLeft: 22, paddingBottom: 29, alignSelf: "flex-start", zIndex: 1 },
  kicker: { alignSelf: "flex-start", color: c.white, backgroundColor: c.purple, fontSize: 10, fontWeight: "900", letterSpacing: .5, marginTop: 10, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7 },
  title: { color: c.text, fontSize: 38, lineHeight: 43, fontWeight: "900", letterSpacing: -2.4, textShadowColor: c.white, textShadowOffset: { width: 1, height: 2 }, textShadowRadius: 1 },
  titleAccent: { color: c.primary, fontSize: 45, lineHeight: 49, textShadowColor: c.text, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  art: { right: 3, bottom: 12, position: "absolute" },
  settingsButton: { position: "absolute", zIndex: 2, top: 10, right: 10, width: 46, height: 46, borderRadius: 15,
    borderWidth: 1.5, borderBottomWidth: 3, borderColor: c.text, backgroundColor: c.white, alignItems: "center", justifyContent: "center" },
  settingsOverlay: { flex: 1, backgroundColor: "#2617449E", justifyContent: "center", alignItems: "center", padding: 24 },
  settingsPanel: { width: "100%", maxWidth: 360, backgroundColor: c.background, borderRadius: 24,
    borderWidth: 2, borderBottomWidth: 5, borderColor: c.text, padding: 20, gap: 10 },
  settingsLabel: { color: c.muted, fontSize: 14, fontWeight: "800", marginTop: 3 },
  languageOption: { minHeight: 48, paddingHorizontal: 14, justifyContent: "space-between", alignItems: "center",
    flexDirection: "row", backgroundColor: c.white, borderWidth: 1.5, borderColor: c.line, borderRadius: 12 },
  languageSelected: { backgroundColor: c.yellowLight, borderColor: c.text },
  languageLabel: { color: c.text, fontSize: 16, fontWeight: "800" },
  section: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10, marginTop: 20, marginBottom: 15 },
  sectionTitle: { color: c.text, fontSize: 24, fontWeight: "900", letterSpacing: -.7 },
  search: { width: "46%", minHeight: 43, paddingHorizontal: 12, color: c.text, backgroundColor: c.white, borderRadius: 12, borderWidth: 1.5, borderColor: c.line },
  row: { gap: "3.5%" },
  tile: { width: "31%", alignItems: "center", marginBottom: 16, gap: 4 },
  icon: { width: "100%", aspectRatio: 1.25, maxHeight: 103, borderRadius: 16, borderWidth: 1.5, borderBottomWidth: 4, borderColor: c.text, alignItems: "center", justifyContent: "center" },
  pressed: { transform: [{ scale: 0.95 }] },
  gameTitle: { color: c.text, fontSize: 13, fontWeight: "900", textAlign: "center", marginTop: 2 },
  gameStatus: { color: c.muted, fontSize: 11, fontWeight: "700" },
  empty: { color: c.muted, textAlign: "center", padding: 20 },
});
