import { LocalizedText as Text, deviceLanguage, setLanguage, translate } from "./localization";
import React, { useEffect, useState } from "react";
import { BackHandler, FlatList, Image, Modal, Pressable, StatusBar, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocales } from "expo-localization";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { games } from "./games";
import { GameIcon } from "./GameArt";
import HomeAdBanner from "./HomeAdBanner";
import GameButton from "./GameButton";
import { startGameAds } from "./gameAds";
import { colors as c, gameTones } from "./theme";

const languageKey = "settings.language";
const homeContentMaxWidth = 580;
const homeRecordKeys = games.flatMap(({ recordKey }) => recordKey ? [recordKey] : []);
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

const homeBanners = {
  ko: require("./assets/home-banner-ko.png"),
  en: require("./assets/home-banner-en.png"),
};

function HomeBanner({ language }) {
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const bannerWidth = Math.min(homeContentMaxWidth, width - left - right);
  const source = homeBanners[language];
  const { width: imageWidth, height: imageHeight } = Image.resolveAssetSource(source);
  const bannerHeight = bannerWidth * imageHeight / imageWidth;

  return (
    <View style={[styles.banner, { height: bannerHeight }]} accessible accessibilityRole="header"
      accessibilityLabel={translate("민이게임천국")}>
      <Image source={source} style={styles.bannerImage} resizeMode="contain" fadeDuration={0} />
    </View>
  );
}

function Home({ language, preference, onSelectLanguage }) {
  const [activeGame, setActiveGame] = useState(null);
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const GameScreen = games.find((game) => game.id === activeGame)?.Screen;

  useEffect(() => {
    if (!activeGame) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      setActiveGame(null);
      return true;
    });
    return () => back.remove();
  }, [activeGame]);

  useEffect(() => {
    if (activeGame || !homeRecordKeys.length) return;
    let mounted = true;
    AsyncStorage.multiGet(homeRecordKeys).then((entries) => {
      if (mounted) setRecords(Object.fromEntries(entries.filter(([, value]) => Number(value) > 0)));
    }).catch(() => {});
    return () => { mounted = false; };
  }, [activeGame]);

  if (GameScreen) return <GameScreen onExit={() => setActiveGame(null)} />;

  const query = search.trim().toLowerCase();
  const matches = games.filter(({ title, category }) =>
    [title, category, translate(title), translate(category)].some((value) => value.toLowerCase().includes(query))
  );

  return (
    <SafeAreaView style={styles.homeSafe}>
      <FlatList
        style={styles.page}
        data={matches}
        numColumns={3}
        keyExtractor={(game) => game.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <>
            <HomeBanner language={language} />
            <View style={styles.section}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, styles.homeSectionTitle]}>미니게임</Text>
              <View style={styles.search}>
                <Svg width={15} height={15} viewBox="0 0 20 20" accessible={false}>
                  <Circle cx="8.5" cy="8.5" r="5" fill="none" stroke={c.muted} strokeWidth={2} />
                  <Path d="m12.3 12.3 4.2 4.2" stroke={c.muted} strokeWidth={2} strokeLinecap="round" />
                </Svg>
                <TextInput accessibilityLabel={translate("게임 검색")} placeholder={translate("게임 검색")} placeholderTextColor={c.muted}
                  value={search} onChangeText={setSearch} returnKeyType="search" style={styles.searchInput} />
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={translate("설정")}
                onPress={() => setSettingsOpen(true)}
                style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}>
                <Svg width={23} height={23} viewBox="0 0 24 24" accessible={false}>
                  <Path d="m10 3-.6 2.2-1.7 1-2.2-.6-2 3.5L5 10.7v2.6l-1.5 1.6 2 3.5 2.2-.6 1.7 1 .6 2.2h4l.6-2.2 1.7-1 2.2.6 2-3.5-1.5-1.6v-2.6l1.5-1.6-2-3.5-2.2.6-1.7-1L14 3Z"
                    fill="none" stroke={c.text} strokeWidth={1.8} strokeLinejoin="round" />
                  <Circle cx="12" cy="12" r="3" fill="none" stroke={c.text} strokeWidth={1.8} />
                </Svg>
              </Pressable>
            </View>
          </>
        }
        renderItem={({ item }) => {
          const playable = Boolean(item.Screen);
          const best = records[item.recordKey];
          const detail = best ? `${translate("최고")} ${Number(best).toLocaleString()}` : translate(playable ? item.category : "준비 중");
          return (
            <Pressable disabled={!playable} accessibilityRole={playable ? "button" : undefined}
              accessibilityLabel={`${translate(item.title)}. ${detail}${item.isNew ? `. ${translate("신규 게임")}` : ""}`}
              onPress={() => setActiveGame(item.id)}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
              <View style={[styles.thumbnail, { backgroundColor: gameTones[item.icon] }]}>
                {item.thumbnail
                  ? <Image source={item.thumbnail} style={styles.thumbnailImage} resizeMode="cover" />
                  : <GameIcon kind={item.icon} size={52} />}
              </View>
              <View style={styles.tileCopy}>
                <Text style={styles.gameTitle} numberOfLines={2}>{item.title}</Text>
                <View style={styles.tileMeta}>
                  {item.isNew
                    ? <Text style={styles.newBadge}>NEW</Text>
                    : <Text style={[styles.gameStatus, best && styles.best]} numberOfLines={1}>{detail}</Text>}
                </View>
              </View>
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

  const language = preference === "ko" || preference === "en" ? preference : deviceLanguage(locales);
  setLanguage(language);
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      {preference === null ? <View style={styles.homeSafe} /> : <Home language={language} preference={preference} onSelectLanguage={selectLanguage} />}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  homeSafe: { flex: 1, backgroundColor: c.background },
  page: { flex: 1, backgroundColor: c.background },
  list: { width: "100%", maxWidth: homeContentMaxWidth, alignSelf: "center", paddingHorizontal: 14, paddingBottom: 20 },
  banner: { backgroundColor: c.sky, marginHorizontal: -14, overflow: "hidden" },
  bannerImage: { width: "100%", height: "100%" },
  settingsButton: { width: 44, height: 44, borderRadius: 14, borderWidth: 1.5, borderBottomWidth: 3,
    borderColor: c.text, backgroundColor: c.white, alignItems: "center", justifyContent: "center" },
  settingsOverlay: { flex: 1, backgroundColor: "#2617449E", justifyContent: "center", alignItems: "center", padding: 24 },
  settingsPanel: { width: "100%", maxWidth: 360, backgroundColor: c.background, borderRadius: 24,
    borderWidth: 2, borderBottomWidth: 5, borderColor: c.text, padding: 20, gap: 10 },
  settingsLabel: { color: c.muted, fontSize: 14, fontWeight: "800", marginTop: 3 },
  languageOption: { minHeight: 48, paddingHorizontal: 14, justifyContent: "space-between", alignItems: "center",
    flexDirection: "row", backgroundColor: c.white, borderWidth: 1.5, borderColor: c.line, borderRadius: 12 },
  languageSelected: { backgroundColor: c.yellowLight, borderColor: c.text },
  languageLabel: { color: c.text, fontSize: 16, fontWeight: "800" },
  section: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 12, marginBottom: 10 },
  sectionTitle: { color: c.text, fontSize: 22, fontWeight: "900", letterSpacing: -.6 },
  homeSectionTitle: { flex: 1 },
  search: { width: "38%", maxWidth: 154, minHeight: 36, paddingHorizontal: 8, gap: 5, flexDirection: "row",
    alignItems: "center", backgroundColor: c.white, borderRadius: 11, borderWidth: 1, borderColor: c.line },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 4, color: c.text, fontSize: 12, fontWeight: "700" },
  row: { gap: "2.5%" },
  tile: { width: "31.66%", marginBottom: 10, overflow: "hidden", backgroundColor: c.white,
    borderWidth: 1.25, borderBottomWidth: 3, borderColor: c.text, borderRadius: 14 },
  thumbnail: { width: "100%", aspectRatio: 1.12, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  thumbnailImage: { width: "100%", height: "100%" },
  tileCopy: { minHeight: 57, paddingHorizontal: 6, paddingTop: 5, paddingBottom: 5, justifyContent: "space-between" },
  tileMeta: { minHeight: 16, flexDirection: "row", alignItems: "center" },
  pressed: { transform: [{ scale: 0.95 }] },
  gameTitle: { color: c.text, fontSize: 12, lineHeight: 15, fontWeight: "900" },
  gameStatus: { flexShrink: 1, color: c.muted, fontSize: 10, fontWeight: "700" },
  best: { color: c.purple, fontWeight: "900" },
  newBadge: { overflow: "hidden", backgroundColor: c.primary, color: c.text, borderRadius: 4,
    paddingHorizontal: 5, fontSize: 9, lineHeight: 15, fontWeight: "900" },
  empty: { color: c.muted, textAlign: "center", padding: 20 },
});
