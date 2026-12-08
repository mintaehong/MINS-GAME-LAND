export const difficulties = [
  { id: "easy", label: "쉬움", digits: 3, attempts: 15 },
  { id: "normal", label: "보통", digits: 3, attempts: 10 },
  { id: "hard", label: "어려움", digits: 4, attempts: 12 },
  { id: "hell", label: "지옥", digits: 5, attempts: 15 },
];

export function drawNumber(length, random = Math.random) {
  const pool = [..."0123456789"];
  return Array.from({ length }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]).join("");
}

export function judgeNumber(answer, guess) {
  let strikes = 0;
  let balls = 0;
  for (let index = 0; index < answer.length; index++) {
    if (guess[index] === answer[index]) strikes++;
    else if (answer.includes(guess[index])) balls++;
  }
  const outs = answer.length - strikes - balls;
  return { strikes, balls, outs, out: outs === answer.length };
}

export function comparePlayers(first, second) {
  if (first.won !== second.won) return first.won ? 1 : -1;
  if (!first.won) return 0;
  return Math.sign(second.guesses.length - first.guesses.length || second.elapsed - first.elapsed);
}
