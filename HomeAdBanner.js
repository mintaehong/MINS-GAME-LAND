import React, { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { colors } from "./theme";
import { getAds, useLiveAds } from "./gameAds";

const iosBannerId = "ca-app-pub-2528436110422130/2072988661";

export default function HomeAdBanner() {
  const [ads, setAds] = useState(null);

  useEffect(() => {
    let mounted = true;
    getAds().then((loaded) => {
      if (mounted) setAds(loaded);
    });
    return () => { mounted = false; };
  }, []);

  if (!ads) return null;

  return (
    <View style={styles.footer}>
      <ads.BannerAd
        unitId={useLiveAds ? iosBannerId : ads.TestIds.BANNER}
        size={ads.BannerAdSize.BANNER}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { alignItems: "center", backgroundColor: colors.background },
});
