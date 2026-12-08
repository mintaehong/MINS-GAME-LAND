import React from "react";
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";
import { colors as c } from "./theme";
import { StackPuppy } from "./GameChrome";

export function Stopwatch({ size = 260, mood = "ready" }) {
  const face = mood === "perfect"
    ? "M88 128q8 13 16 0m31 0q8 13 16 0m-40 22q9 11 18 0"
    : mood === "miss"
      ? "M88 129l13 9m0-9-13 9m58-9 13 9m0-9-13 9m-35 13q9-7 18 0"
      : mood === "close"
        ? "M91 133h3m52 0h3m-36 18q7 3 14-1"
        : "M91 133h3m52 0h3m-39 15q10 9 20 0";
  return (
    <Svg width={size} height={size} viewBox="0 0 240 240" accessible={false}>
      <Ellipse cx="122" cy="219" rx="73" ry="12" fill={c.secondary} />
      <Path d="M41 80V56m-12 12h24m137 91v-20m-10 10h20" stroke={c.primary} strokeWidth="5" strokeLinecap="round" />
      <Circle cx="202" cy="72" r="5" fill={c.primary} />
      <Circle cx="41" cy="163" r="5" fill={c.primary} />
      <G rotation="-10" origin="120,125" stroke={c.text} strokeWidth="4" strokeLinejoin="round">
        <Rect x="109" y="37" width="23" height="28" rx="5" fill={c.primary} />
        <Rect x="96" y="28" width="48" height="17" rx="7" fill={c.secondary} />
        <Path d="M162 71l12-14 14 13-14 14" fill={c.primary} />
        <Circle cx="120" cy="131" r="72" fill={c.primary} />
        <Circle cx="120" cy="127" r="57" fill={c.background} />
        <Path d="M120 79v7m0 82v7m-47-48h7m80 0h7" strokeLinecap="round" />
        <Path d="M120 128l15-25" stroke={c.primary} strokeWidth="7" strokeLinecap="round" />
        <Circle cx="120" cy="128" r="5" fill={c.primary} strokeWidth="2" />
        <Path d={face} fill="none" strokeLinecap="round" />
        <Ellipse cx="87" cy="144" rx="7" ry="3" fill={c.secondary} stroke="none" />
        <Ellipse cx="153" cy="144" rx="7" ry="3" fill={c.secondary} stroke="none" />
      </G>
    </Svg>
  );
}

const outlines = {
  colors: "M8 9h18v18H8zM37 9h18v18H37zM8 37h18v18H8zM37 37h18v18H37z",
  target: "M32 9a23 23 0 1 0 0 46 23 23 0 0 0 0-46zm0 11a12 12 0 1 0 0 24 12 12 0 0 0 0-24zm0 11v2",
  coin: "M32 8a24 24 0 1 0 0 48 24 24 0 0 0 0-48zm-8 16 4 17 4-13 4 13 4-17m-19 8h22",
  memory: "M12 12h40v40H12zM12 32h40M32 12v40m-12-32h4m16 20h4",
  fridge: "M16 8h32v48H16zM16 27h32M22 17v4m0 13v9",
  signal: "M21 7h22v50H21zM32 14a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 26a5 5 0 1 0 0 10 5 5 0 0 0 0-10z",
  bridge: "M8 47q11-11 22 0-11 11-22 0zm22-15q11-11 22 0-11 11-22 0zm-16-16q11-11 22 0-11 11-22 0z",
  slice: "M9 49 31 9q17 13 24 35c-19 12-33 14-46 5zm20-11h1m9-6h1m1 11h1",
  phone: "M19 7h26v50H19zM27 15h10m-7 34h4",
  count: "M12 12h13v13H12zm27 0h13v13H39zM12 39h13v13H12zm27 0h13v13H39z",
};

export function GameIcon({ kind, size = 55 }) {
  if (kind === "timing") return <Stopwatch size={size} />;
  if (kind === "puppy") return <StackPuppy width={size} height={size * .61} />;
  if (kind === "baseball") return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
      <Circle cx="32" cy="32" r="24" fill={c.white} stroke={c.text} strokeWidth="2.5" />
      <Path d="M17 13q15 14 1 38m29-38q-15 14-1 38M19 21l-7 3m10 5-8 2m8 6-8-1m4 8-6-3m32-20 7 3m-10 5 8 2m-8 6 8-1m-4 8 6-3"
        fill="none" stroke={c.red} strokeWidth="2.1" strokeLinecap="round" />
    </Svg>
  );
  if (kind === "colors") {
    return (
      <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
        {[c.sky, c.pink, c.primary, c.secondary].map((color, index) => (
          <Rect key={color} x={9 + index % 2 * 25} y={9 + Math.floor(index / 2) * 25}
            width="21" height="21" rx="5" fill={color} stroke={c.text} strokeWidth="2.5" />
        ))}
      </Svg>
    );
  }
  if (kind === "signal") {
    return (
      <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
        <Rect x="20" y="5" width="24" height="54" rx="8" fill={c.purple} stroke={c.text} strokeWidth="2.5" />
        <Circle cx="32" cy="18" r="6" fill={c.red} stroke={c.text} strokeWidth="1.5" />
        <Circle cx="32" cy="32" r="6" fill={c.primary} stroke={c.text} strokeWidth="1.5" />
        <Circle cx="32" cy="46" r="6" fill={c.green} stroke={c.text} strokeWidth="1.5" />
      </Svg>
    );
  }
  const fill = { target: c.red, coin: c.primary, memory: c.purpleLight, fridge: c.white,
    bridge: c.sky, slice: c.red, phone: c.pink, count: c.yellowLight }[kind];
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessible={false}>
      <Path d={outlines[kind]} fill={fill} fillRule="evenodd" stroke={c.text} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}
