import React from "react";
import { Animated, Text } from "react-native";
import english from "./English";

let language = "en";

export function deviceLanguage(locales) {
  return locales[0]?.languageCode === "ko" ? "ko" : "en";
}

export function setLanguage(value) {
  language = value;
}

export function translate(value) {
  if (language !== "en" || typeof value !== "string") return value;
  if (Object.hasOwn(english, value)) return english[value];
  const trimmed = value.trim();
  return trimmed && Object.hasOwn(english, trimmed) ? value.replace(trimmed, english[trimmed]) : value;
}

export function formatMessage(parts, ...values) {
  if (language === "en") {
    const key = parts.join("{}");
    if (Object.hasOwn(english, key)) {
      let index = 0;
      return english[key].replace(/\{\}/g, () => String(translate(values[index++])));
    }
  }
  return parts.reduce((result, part, index) => result + part + (index < values.length ? values[index] : ""), "");
}

function translatedChildren(children) {
  return Array.isArray(children) ? children.map(translatedChildren) : translate(children);
}

export function LocalizedText({ children, accessibilityLabel, ...props }) {
  return <Text {...props} accessibilityLabel={translate(accessibilityLabel)}>{translatedChildren(children)}</Text>;
}

export function LocalizedAnimatedText({ children, ...props }) {
  return <Animated.Text {...props}>{translatedChildren(children)}</Animated.Text>;
}
