import { useEffect, useRef } from "react";
import { AppState, Platform, TurboModuleRegistry } from "react-native";

const iosInterstitialId = "ca-app-pub-2528436110422130/3801003305";
const gamesPerAd = 5;
export const useLiveAds = !__DEV__ && process.env.EXPO_PUBLIC_ADMOB_LIVE === "true";

let adsReady;
let interstitial;
let completedGames = 0;

async function loadAds() {
  const ads = require("react-native-google-mobile-ads");
  const consent = await ads.AdsConsent.gatherConsent().catch(() => ads.AdsConsent.getConsentInfo());
  if (!consent.canRequestAds) return null;
  await ads.default().initialize();
  return ads;
}

export function getAds() {
  if (Platform.OS !== "ios" || !TurboModuleRegistry.get("RNGoogleMobileAdsModule")) {
    return Promise.resolve(null);
  }
  adsReady ??= loadAds().catch(() => null).then((ads) => {
    if (!ads) adsReady = undefined;
    return ads;
  });
  return adsReady;
}

export async function preloadGameAd() {
  const ads = await getAds();
  if (!ads) return;
  if (!interstitial) {
    interstitial = ads.InterstitialAd.createForAdRequest(
      useLiveAds ? iosInterstitialId : ads.TestIds.INTERSTITIAL,
    );
    interstitial.addAdEventListener(ads.AdEventType.CLOSED, () => interstitial.load());
  }
  interstitial.load();
}

async function showGameAd() {
  completedGames = Math.min(gamesPerAd, completedGames + 1);
  if (completedGames < gamesPerAd || !interstitial?.loaded || AppState.currentState !== "active") {
    await preloadGameAd();
    return;
  }

  completedGames = 0;
  try {
    await interstitial.show();
  } catch {
    completedGames = gamesPerAd;
    await preloadGameAd();
  }
}

export function useCompletedGameAd(completed) {
  const counted = useRef(false);
  useEffect(() => {
    if (completed && !counted.current) showGameAd().catch(() => {});
    counted.current = completed;
  }, [completed]);
}
