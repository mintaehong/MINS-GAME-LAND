import { useEffect, useRef } from "react";
import { AppState, Platform, TurboModuleRegistry } from "react-native";

const iosInterstitialId = "ca-app-pub-2528436110422130/3801003305";
const adIntervalMs = 3 * 60 * 1000;
export const useLiveAds = !__DEV__ && process.env.EXPO_PUBLIC_ADMOB_LIVE === "true";

let adsReady;
let interstitial;
let foregroundMs = 0;
let activeSince = null;
let showingAd = false;

function updateAdClock(active) {
  const now = performance.now();
  if ((!active || showingAd) && activeSince !== null) {
    foregroundMs += now - activeSince;
    activeSince = null;
  } else if (active && !showingAd && activeSince === null) {
    activeSince = now;
  }
}

export function startGameAds() {
  const subscription = AppState.addEventListener("change", (state) => updateAdClock(state === "active"));
  updateAdClock(AppState.currentState === "active");
  preloadGameAd().catch(() => {});
  return () => {
    subscription.remove();
    updateAdClock(false);
  };
}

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

async function preloadGameAd() {
  const ads = await getAds();
  if (!ads) return;
  if (!interstitial) {
    interstitial = ads.InterstitialAd.createForAdRequest(
      useLiveAds ? iosInterstitialId : ads.TestIds.INTERSTITIAL,
    );
    interstitial.addAdEventListener(ads.AdEventType.CLOSED, () => {
      foregroundMs = 0;
      showingAd = false;
      updateAdClock(AppState.currentState === "active");
      interstitial.load();
    });
    interstitial.addAdEventListener(ads.AdEventType.ERROR, () => {
      if (!showingAd) return;
      showingAd = false;
      updateAdClock(AppState.currentState === "active");
    });
  }
  interstitial.load();
}

async function showGameAd() {
  if (showingAd || AppState.currentState !== "active") return;
  const elapsed = foregroundMs + (activeSince === null ? 0 : performance.now() - activeSince);
  if (elapsed < adIntervalMs || !interstitial?.loaded) {
    await preloadGameAd();
    return;
  }

  showingAd = true;
  updateAdClock(false);
  try {
    await interstitial.show();
  } catch {
    showingAd = false;
    updateAdClock(AppState.currentState === "active");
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
