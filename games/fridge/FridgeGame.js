import { LocalizedText as Text, formatMessage, LocalizedAnimatedText } from "../../localization";
import { useCompletedGameAd } from "../../gameAds";
import React, { useEffect, useRef, useState } from "react";
import { Animated, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import Svg, { Path } from "react-native-svg";
import GameButton from "../../GameButton";
import { canPlace, createFridge, rotate } from "./fridgePuzzle";
import { colors as c } from "../../theme";
import { GameHeader, MinReaction, gameUI } from "../../GameChrome";

const recordKey = "fridge-game.best";
const foods = [
  { name: "우유", color: c.secondary, art: "M10 12l5-6h11l5 6v22H10zm0 0h21m-8 0v22" },
  { name: "달걀", color: c.background, art: "M20 5c5 0 11 11 11 18a11 11 0 0 1-22 0c0-7 6-18 11-18z" },
  { name: "수박", color: c.primary, art: "M5 23 20 7l15 16c-8 12-22 12-30 0zm4 3c7 5 15 5 22 0m-15-6v1m8-1v1" },
  { name: "음료", color: c.surface, art: "M11 10h18v22H11zM17 10V6h6m-9 13h12" },
];

function FoodArt({ food, size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessible={false}>
      <Path d={food.art} fill="none" stroke={c.text} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function play(audio) {
  audio.seekTo(0).then(() => audio.play()).catch(() => {});
}

function shouldDrag(fromBoard, dx, dy) {
  return fromBoard ? Math.hypot(dx, dy) > 7 : dy < -7 && Math.abs(dy) > Math.abs(dx);
}

function pieceOutline(hasNeighbor) {
  return {
    borderTopWidth: hasNeighbor(0, -1) ? 0 : 2,
    borderBottomWidth: hasNeighbor(0, 1) ? 0 : 2,
    borderLeftWidth: hasNeighbor(-1, 0) ? 0 : 2,
    borderRightWidth: hasNeighbor(1, 0) ? 0 : 2,
  };
}

function usePieceDrag({ piece, fromBoard, onDragStart, onDrag, onDrop, onCancel }) {
  const handlers = useRef(null);
  handlers.current = { piece, fromBoard, onDragStart, onDrag, onDrop, onCancel };
  const touchStart = useRef(null);
  const pointer = useRef(null);
  const dragged = useRef(false);
  const responder = useRef(null);
  if (!responder.current) {
    responder.current = PanResponder.create({
      onStartShouldSetPanResponderCapture: (event) => {
        const { pageX, pageY } = event.nativeEvent;
        touchStart.current = { x: pageX, y: pageY };
        return false;
      },
      onMoveShouldSetPanResponder: (_, { dx, dy }) => {
        if (!handlers.current.piece) return false;
        return shouldDrag(handlers.current.fromBoard, dx, dy);
      },
      onPanResponderGrant: (event, gesture) => {
        const { piece, fromBoard, onDragStart } = handlers.current;
        const { pageX, pageY } = event.nativeEvent;
        onDragStart(piece, pageX, pageY, fromBoard, touchStart.current?.x ?? gesture.x0, touchStart.current?.y ?? gesture.y0);
      },
      onPanResponderMove: (_, gesture) => handlers.current.onDrag(gesture.moveX, gesture.moveY),
      onPanResponderRelease: (_, gesture) => handlers.current.onDrop(gesture.moveX, gesture.moveY),
      onPanResponderTerminate: () => handlers.current.onCancel(),
      onPanResponderTerminationRequest: () => false,
    });
  }
  if (Platform.OS === "web") return {
    onPointerDown: (event) => {
      if (!piece || event.button !== 0 || !event.isPrimary) return;
      dragged.current = false;
      pointer.current = { id: event.pointerId, x: event.pageX, y: event.pageY };
    },
    onPointerMove: (event) => {
      const start = pointer.current;
      if (start?.id !== event.pointerId) return;
      if (!dragged.current && shouldDrag(fromBoard, event.pageX - start.x, event.pageY - start.y)) {
        dragged.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        onDragStart(piece, event.pageX, event.pageY, fromBoard, start.x, start.y);
      }
      if (dragged.current) onDrag(event.pageX, event.pageY);
    },
    onPointerUp: (event) => {
      if (pointer.current?.id !== event.pointerId) return;
      pointer.current = null;
      if (dragged.current) onDrop(event.pageX, event.pageY);
    },
    onPointerCancel: () => {
      pointer.current = null;
      if (dragged.current) onCancel();
    },
    onClickCapture: (event) => {
      if (!dragged.current) return;
      dragged.current = false;
      event.stopPropagation();
      event.preventDefault();
    },
  };
  return responder.current.panHandlers;
}

function DraggablePiece({ piece, active, onSelect, ...dragHandlers }) {
  const handlers = usePieceDrag({ piece, fromBoard: false, ...dragHandlers });
  const food = foods[piece.id % foods.length];
  const cells = piece.cells;
  return (
    <View {...handlers} style={Platform.OS === "web" ? styles.webDrag : undefined}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${food.name} ${piece.id + 1}`}
        accessibilityState={{ selected: active }} onPress={() => onSelect(piece)}
        style={({ pressed }) => [styles.piece, active && styles.selected, pressed && styles.pressed]}>
        <View pointerEvents="none" style={{
          width: (1 + Math.max(...cells.map(([x]) => x))) * 14,
          height: (1 + Math.max(...cells.map(([, y]) => y))) * 14,
        }}>
          {cells.map(([x, y], index) => (
            <View key={`${x},${y}`} style={[styles.miniCell, {
              left: x * 14, top: y * 14, backgroundColor: food.color,
            }]}>
              {index === 0 && <FoodArt food={food} size={11} />}
            </View>
          ))}
        </View>
        <Text style={styles.foodName}>{food.name}</Text>
      </Pressable>
    </View>
  );
}

function FridgeCell({ cell, outline, size, x, y, onPlace, full, dimmed, ...dragHandlers }) {
  const handlers = usePieceDrag({ piece: cell?.placement, fromBoard: true, ...dragHandlers });
  return (
    <View {...handlers} style={cell && Platform.OS === "web" ? styles.webBoardDrag : undefined}>
      <Pressable accessibilityRole="button" accessibilityLabel={formatMessage`${y + 1}행 ${x + 1}열`}
        onPress={() => { if (!cell && !full) onPlace(x, y); }} disabled={full && !cell}
        style={[styles.cell, { width: size, height: size }, cell && !dimmed && [
          styles.occupiedCell, outline, { backgroundColor: cell.food.color },
        ]]}>
        {cell?.first && !dimmed && <FoodArt food={cell.food} size={size * .66} />}
      </Pressable>
    </View>
  );
}

export default function FridgeGame({ onExit }) {
  const { width } = useWindowDimensions();
  const boardSize = Math.min(width - 48, 350);
  const [level, setLevel] = useState(1);
  const [puzzle, setPuzzle] = useState(() => createFridge(1));
  const [best, setBest] = useState(null);
  const [newBest, setNewBest] = useState(false);
  const [placements, setPlacements] = useState([]);
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState("");
  const [drag, setDrag] = useState(null);
  const dragSession = useRef(null);
  const rootRef = useRef(null);
  const gridRef = useRef(null);
  const pulse = useRef(new Animated.Value(0)).current;
  const tap = useAudioPlayer(require("../../assets/audio/tap.wav"));
  const success = useAudioPlayer(require("../../assets/audio/success.wav"));
  const miss = useAudioPlayer(require("../../assets/audio/miss.wav"));
  const records = useAudioPlayer(require("../../assets/audio/record.wav"));
  const cellSize = boardSize / puzzle.side;
  const remaining = puzzle.pieces.filter((piece) => !placements.some(({ id }) => id === piece.id));
  const full = remaining.length === 0;
  useCompletedGameAd(full);
  const filled = new Map();
  for (const placement of placements) {
    placement.cells.forEach(([dx, dy], index) => {
      const key = (placement.y + dy) * puzzle.side + placement.x + dx;
      filled.set(key, { food: foods[placement.id % foods.length], placement, first: index === 0 });
    });
  }

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(recordKey).then((value) => {
      const stored = Number(value);
      if (active) setBest(Number.isSafeInteger(stored) && stored > 0 ? stored : 0);
    }).catch(() => { if (active) setBest(0); });
    return () => {
      active = false;
      pulse.stopAnimation();
    };
  }, [pulse]);

  function choose(piece) {
    setSelected(piece);
    setMessage("");
    play(tap);
  }

  function turn() {
    if (!selected) return;
    setSelected({ ...selected, cells: rotate(selected.cells) });
    setMessage("");
    play(tap);
    Haptics.selectionAsync().catch(() => {});
  }

  function feedback() {
    pulse.setValue(0);
    Animated.timing(pulse, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  }

  function occupiedWithout(piece) {
    return new Set([...filled].filter(([, cell]) => cell.placement.id !== piece.id).map(([index]) => index));
  }

  function put(piece, x, y, fromBoard = false) {
    if (best === null || (full && !fromBoard)) return;
    const occupied = fromBoard ? occupiedWithout(piece) : filled;
    if (!canPlace(piece.cells, x, y, puzzle.side, occupied)) {
      setMessage("이 자리는 좁아요");
      play(miss);
      feedback();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    if (fromBoard) {
      setPlacements(placements.map((placement) => placement.id === piece.id ? { ...piece, x, y } : placement));
      setMessage(full ? "빈틈없이 채웠어요!" : "");
      play(tap);
      Haptics.selectionAsync().catch(() => {});
      return;
    }
    setPlacements([...placements, { ...piece, x, y }]);
    const complete = remaining.length === 1;
    setSelected(null);
    setMessage(complete ? "빈틈없이 채웠어요!" : "");
    if (complete) {
      feedback();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (level > best) {
        setNewBest(true);
        setBest(level);
        AsyncStorage.setItem(recordKey, String(level)).catch(() => {});
        play(records);
      } else {
        play(success);
      }
    } else {
      play(tap);
      Haptics.selectionAsync().catch(() => {});
    }
  }

  function place(x, y) {
    if (!selected) {
      setMessage("아래에서 식재료를 먼저 골라요");
      return;
    }
    put(selected, x - selected.cells[0][0], y);
  }

  function dragPosition(session, x, y) {
    const centerX = x - session.grid.x;
    const centerY = y - session.grid.y;
    const left = centerX - session.grabX;
    const top = centerY - session.grabY;
    const inGrid = centerX >= 0 && centerX < boardSize && centerY >= 0 && centerY < boardSize;
    if (!inGrid) return { left, top, inGrid };
    const column = Math.round(left / cellSize);
    const row = Math.round(top / cellSize);
    const valid = canPlace(session.piece.cells, column, row, puzzle.side, session.occupied);
    return { left: column * cellSize, top: row * cellSize, row, column, inGrid, valid };
  }

  function moveDrag(x, y) {
    const session = dragSession.current;
    if (!session) return;
    session.pointer = { x, y };
    if (!session.grid || !session.root) return;
    setDrag({ ...dragPosition(session, x, y), piece: session.piece, fromBoard: session.fromBoard,
      offsetX: session.grid.x - session.root.x, offsetY: session.grid.y - session.root.y });
  }

  function beginDrag(piece, x, y, fromBoard, startX, startY) {
    if (best === null || (full && !fromBoard)) return;
    const session = {
      piece,
      fromBoard,
      pointer: { x, y },
      grabX: (1 + Math.max(...piece.cells.map(([dx]) => dx))) * cellSize / 2,
      grabY: (1 + Math.max(...piece.cells.map(([, dy]) => dy))) * cellSize / 2,
      occupied: fromBoard ? occupiedWithout(piece) : filled,
    };
    dragSession.current = session;
    if (!fromBoard) setSelected(piece);
    setMessage("");
    play(tap);
    const measure = (ref, key) => ref.current?.measure((_, __, ___, ____, pageX, pageY) => {
      if (dragSession.current !== session) return;
      session[key] = { x: pageX, y: pageY };
      if (key === "grid" && fromBoard) {
        session.grabX = startX - pageX - piece.x * cellSize;
        session.grabY = startY - pageY - piece.y * cellSize;
      }
      moveDrag(session.pointer.x, session.pointer.y);
    });
    measure(gridRef, "grid");
    measure(rootRef, "root");
  }

  function cancelDrag() {
    dragSession.current = null;
    setDrag(null);
  }

  function drop(x, y) {
    const session = dragSession.current;
    cancelDrag();
    if (!session?.grid) return;
    const position = dragPosition(session, x, y);
    if (position.inGrid) {
      put(session.piece, position.column, position.row, session.fromBoard);
    }
  }

  function undo() {
    if (!placements.length) return;
    const { id, cells } = placements.at(-1);
    setPlacements(placements.slice(0, -1));
    setSelected({ id, cells });
    setMessage("");
    play(tap);
  }

  function advance() {
    const next = level + 1;
    setPuzzle(createFridge(next));
    setLevel(next);
    setNewBest(false);
    setPlacements([]);
    setSelected(null);
    setMessage("");
    play(tap);
  }

  return (
    <SafeAreaView style={styles.page}>
      <View ref={rootRef} collapsable={false} style={styles.dragRoot}>
      <ScrollView contentContainerStyle={styles.content} scrollEnabled={!drag} bounces={false}>
        <GameHeader title="냉장고 테트리스" onExit={onExit} outcome={full ? (newBest ? "record" : "success") : undefined} />

        <View style={styles.hud}>
          <Text style={styles.caption}>냉장고 <Text style={styles.value}>{level}</Text></Text>
          <Text style={styles.caption}>채운 칸 <Text style={styles.value}>{filled.size}/{puzzle.side ** 2}</Text></Text>
          <Text style={styles.caption}>최고 <Text style={styles.value}>{best ?? "–"}</Text></Text>
        </View>
        <View style={styles.stage}>
          <Animated.View style={[styles.fridge, { width: boardSize + 20 }, message === "이 자리는 좁아요" && {
            transform: [{ translateX: pulse.interpolate({ inputRange: [0, .2, .4, .65, 1], outputRange: [0, -5, 5, -3, 0] }) }],
          }]}>
            <View pointerEvents="none" style={styles.freezer}>
              <View style={styles.freezerHandle} />
            </View>
            <View style={styles.fridgeOpening}>
            <View ref={gridRef} collapsable={false} style={styles.grid}>
            {Array.from({ length: puzzle.side }, (_, y) => (
              <View key={y} style={styles.row}>
                {Array.from({ length: puzzle.side }, (_, x) => {
                  const cell = filled.get(y * puzzle.side + x);
                  const outline = cell && pieceOutline((dx, dy) => {
                    const column = x + dx;
                    return column >= 0 && column < puzzle.side &&
                      filled.get((y + dy) * puzzle.side + column)?.placement.id === cell.placement.id;
                  });
                  return (
                    <FridgeCell key={x} cell={cell} outline={outline} size={cellSize} x={x} y={y} full={full} onPlace={place}
                      dimmed={drag?.fromBoard && drag.piece.id === cell?.placement.id}
                      onDragStart={beginDrag} onDrag={moveDrag} onDrop={drop} onCancel={cancelDrag} />
                  );
                })}
              </View>
            ))}
            </View>
            </View>
            <View pointerEvents="none" style={styles.vent}>
              <View style={styles.ventSlot} /><View style={styles.ventSlot} /><View style={styles.ventSlot} />
            </View>
          </Animated.View>
          {full && <MinReaction outcome={newBest ? "record" : "success"} size={103} />}
          {!full && message === "이 자리는 좁아요" && <View pointerEvents="none" style={styles.reactionBadge}>
            <MinReaction outcome="close" size={68} />
          </View>}
          <LocalizedAnimatedText accessibilityLiveRegion="polite" style={[styles.prompt, full && {
            transform: [{ translateY: pulse.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }]}>
            {message || (selected ? "끌어 놓거나 왼쪽 위 칸을 눌러요" : "식재료를 냉장고로 끌어 놓아요")}
          </LocalizedAnimatedText>
        </View>
        {full ? <GameButton label="다음 냉장고" onPress={advance} /> : (
            <ScrollView horizontal scrollEnabled={!drag} showsHorizontalScrollIndicator style={styles.trayScroll} contentContainerStyle={styles.tray}>
              {remaining.map((piece) => {
                const active = selected?.id === piece.id;
                return (
                  <DraggablePiece key={piece.id} piece={active ? selected : piece} active={active}
                    onSelect={choose} onDragStart={beginDrag} onDrag={moveDrag} onDrop={drop} onCancel={cancelDrag} />
                );
              })}
            </ScrollView>
        )}
        {!full && (
            <View style={styles.controls}>
              <Pressable accessibilityRole="button" disabled={!selected} onPress={turn}
                style={[styles.control, !selected && styles.disabled]}><Text style={styles.controlText}>회전</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={!placements.length} onPress={undo}
                style={[styles.control, !placements.length && styles.disabled]}><Text style={styles.controlText}>되돌리기</Text></Pressable>
            </View>
        )}
      </ScrollView>
      {drag && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {drag.piece.cells.map(([x, y], index) => {
            const food = foods[drag.piece.id % foods.length];
            const outline = pieceOutline((dx, dy) => drag.piece.cells.some(([column, row]) => column === x + dx && row === y + dy));
            return (
              <View key={index} style={[styles.ghost, outline, {
                left: drag.offsetX + drag.left + x * cellSize, top: drag.offsetY + drag.top + y * cellSize,
                width: cellSize, height: cellSize, backgroundColor: food.color,
              }, drag.inGrid && !drag.valid && styles.invalidGhost]}>
                {index === 0 && <FoodArt food={food} size={cellSize * .66} />}
              </View>
            );
          })}
        </View>
      )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.background },
  dragRoot: { flex: 1 },
  content: { flexGrow: 1, width: "100%", maxWidth: 490, alignSelf: "center", paddingHorizontal: 18, paddingVertical: 8, gap: 12 },
  hud: { ...gameUI.hud, flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 },
  caption: { ...gameUI.caption },
  value: { ...gameUI.number, fontSize: 18 },
  stage: { flexGrow: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  reactionBadge: { position: "absolute", right: 4, bottom: 47 },
  fridge: { alignItems: "center", backgroundColor: "#FFFFFF", paddingHorizontal: 8, borderRadius: 22, borderWidth: 2, borderColor: "#B9B7BF" },
  freezer: { width: "100%", height: 34, alignItems: "flex-end", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: "#D9D7DF", marginBottom: 5, paddingRight: 9 },
  freezerHandle: { width: 38, height: 7, borderRadius: 4, backgroundColor: "#C4C2CC", borderWidth: 1, borderColor: "#A6A3AF" },
  fridgeOpening: { alignSelf: "stretch", alignItems: "center" },
  grid: { backgroundColor: "#FFFFFF" },
  vent: { flexDirection: "row", gap: 4, height: 19, alignItems: "center" },
  ventSlot: { width: 15, height: 2, borderRadius: 1, backgroundColor: "#B9B7BF" },
  row: { flexDirection: "row" },
  cell: { borderWidth: 1, borderColor: "#DBDAE1", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  occupiedCell: { borderColor: c.muted },
  prompt: { color: c.text, fontSize: 16, fontWeight: "900", textAlign: "center" },
  trayScroll: { flexGrow: 0 },
  webDrag: { touchAction: "pan-x" },
  webBoardDrag: { touchAction: "none" },
  tray: { gap: 6, paddingVertical: 3 },
  piece: { width: 72, height: 83, alignItems: "center", justifyContent: "center", gap: 3, borderRadius: 13, borderWidth: 2, borderColor: c.surface, backgroundColor: c.surface },
  selected: { borderColor: c.text, backgroundColor: c.secondary },
  miniCell: { position: "absolute", width: 14, height: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.muted },
  foodName: { color: c.text, fontSize: 11, fontWeight: "900" },
  controls: { flexDirection: "row", gap: 8 },
  control: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 13, backgroundColor: c.secondary },
  controlText: { color: c.text, fontWeight: "900" },
  disabled: { opacity: .48 },
  pressed: gameUI.press,
  ghost: { position: "absolute", opacity: .83, borderColor: c.text, alignItems: "center", justifyContent: "center" },
  invalidGhost: { opacity: .53, borderStyle: "dashed" },
});
