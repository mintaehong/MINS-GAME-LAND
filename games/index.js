import TimingGame from "./timing/TimingGame";
import ColorGame from "./colors/ColorGame";
import PuppyStackGame, { recordKey as puppyRecordKey } from "./puppy-stack/PuppyStackGame";
import MatchGame, { recordKey as matchRecordKey } from "./match/MatchGame";
import ChangeGame from "./change/ChangeGame";
import MemoryGame from "./memory/MemoryGame";
import FridgeGame from "./fridge/FridgeGame";
import SignalGame from "./signal/SignalGame";
import BridgeGame, { recordKey as bridgeRecordKey } from "./bridge/BridgeGame";
import SliceGame from "./slice/SliceGame";
import OfficeGame from "./office/OfficeGame";
import CountGame, { recordKey as countRecordKey } from "./count/CountGame";
import NumberBaseballGame from "./number-baseball/NumberBaseballGame";

export const games = [
  { id: "timing", Screen: TimingGame, thumbnail: require("../assets/game-thumbnails/timing.png"), title: "딱 10초", category: "타이밍", icon: "timing", description: "0.50~10.00초 사이의 목표 시간을 맞혀요." },
  { id: "colors", Screen: ColorGame, thumbnail: require("../assets/game-thumbnails/colors.png"), title: "너만 색이 달라", category: "순발력", icon: "colors", description: "색이 다른 칸을 찾아 30문제를 빠르게 풀어요." },
  { id: "puppy", Screen: PuppyStackGame, thumbnail: require("../assets/game-thumbnails/puppy.png"), recordKey: puppyRecordKey, title: "강아지 쌓기", category: "물리", icon: "puppy", description: "움직이는 강아지를 떨어뜨려 높이 쌓아요." },
  { id: "match", Screen: MatchGame, thumbnail: require("../assets/game-thumbnails/match.png"), recordKey: matchRecordKey, title: "딱 맞춰", category: "감각", icon: "target", description: "원을 키워 목표 원의 크기에 맞춰요." },
  { id: "change", Screen: ChangeGame, thumbnail: require("../assets/game-thumbnails/change.png"), title: "거스름돈 주세요", category: "두뇌", icon: "coin", description: "손님에게 정확한 거스름돈을 돌려줘요." },
  { id: "memory", Screen: MemoryGame, thumbnail: require("../assets/game-thumbnails/memory.png"), title: "기억나?", category: "기억력", icon: "memory", description: "숫자의 위치를 기억해서 순서대로 눌러요." },
  { id: "fridge", Screen: FridgeGame, thumbnail: require("../assets/game-thumbnails/fridge.png"), title: "냉장고 테트리스", category: "퍼즐", icon: "fridge", description: "여러 가지 식재료를 냉장고에 빈틈없이 넣어요." },
  { id: "signal", Screen: SignalGame, thumbnail: require("../assets/game-thumbnails/signal.png"), title: "누르지 마!", category: "반응속도", icon: "signal", description: "버튼이 초록색으로 바뀌는 순간에만 눌러요." },
  { id: "bridge", Screen: BridgeGame, thumbnail: require("../assets/game-thumbnails/bridge.png"), recordKey: bridgeRecordKey, title: "징검다리", category: "무한 기록", icon: "bridge", description: "발밑 돌이 사라지기 전에 다음 돌로 건너요." },
  { id: "slice", Screen: SliceGame, thumbnail: require("../assets/game-thumbnails/slice.png"), title: "정확히 반반", category: "감각 퍼즐", icon: "slice", description: "음식과 도형을 잘라 정확히 반으로 나눠요." },
  { id: "office", Screen: OfficeGame, thumbnail: require("../assets/game-thumbnails/office.png"), title: "월급 루팡", category: "타이밍", icon: "phone", description: "상사가 돌아보기 전에 화면에서 손을 떼요." },
  { id: "count", Screen: CountGame, thumbnail: require("../assets/game-thumbnails/count.png"), recordKey: countRecordKey, title: "몇 개게?", category: "관찰력", icon: "count", description: "잠깐 나타난 물건이 몇 개였는지 맞혀요." },
  { id: "numberBaseball", Screen: NumberBaseballGame, thumbnail: require("../assets/game-thumbnails/number-baseball.png"), isNew: true, title: "숫자야구", category: "두뇌", icon: "baseball", description: "스트라이크와 볼을 단서로 숨은 숫자를 맞혀요." },
];

