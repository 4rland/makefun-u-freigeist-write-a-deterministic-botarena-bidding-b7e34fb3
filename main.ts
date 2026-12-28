// BotArena bidding strategy — short note
//
// How it chooses a bid (deterministic: a pure function of the moment line,
// no randomness, no clock, no network, no state carried between lines):
//
//   * No valid bid exists -> "pass". That is when the order is larger than
//     the capacity left, or its ceiling is not above the cost of
//     3 points per capacity unit. Those are the only forced passes.
//   * Otherwise the order is judged by its margin density: the room
//     between cost and ceiling, per capacity unit spent. Capacity is the
//     scarce resource (24 units against 30 orders), so an order whose
//     density is below a threshold is passed over and the capacity is
//     kept for a richer order later. The threshold is a shadow price on
//     capacity: it rises while capacity is scarce relative to the orders
//     still to come, and it collapses in the endgame (last three orders)
//     or when capacity is plentiful, because unspent capacity is worth
//     nothing once the duel ends.
//   * When it bids, it shades only lightly: the bid keeps most of the room
//     above cost (a little more while capacity is scarce). Simulation
//     showed why: capacity, not win rate, is the binding constraint, and
//     opponents who bid near cost fill their own capacity with cheap
//     orders and then cannot contest the rich ones, so conceding those
//     cheap wins and taking the dense orders near the ceiling earns far
//     more than undercutting. Bidding still lower from seat 2 (seat 1
//     wins equal bids) was also tested and cost more in conceded margin
//     than it gained in extra wins, so both seats bid the same.
//   * The result is always clamped into the valid range: strictly above
//     cost, never above the ceiling, a whole number of points.
//
// The constants were tuned offline by simulating duels (30 orders, size
// 1-5, ceiling 8-28, 24 capacity, seats swapped) against several opponent
// archetypes: a ceiling-shader, a cost-plus bidder, a capacity hoarder, a
// fixed-seed random bidder, a midpoint bidder and a large-orders-only
// bidder. Only the tuned constants ship; the simulation does not.

type Moment = {
  order: number;
  size: number;
  ceiling: number;
  capacity: number;
  seat: number;
};

// Tuned constants (see note above).
const COST_PER_UNIT = 3;
const DENSITY_THRESHOLD = 4.0; // base shadow price, points of room per unit
const SCARCITY_EXPONENT = 0.6; // how fast the threshold eases as capacity frees up
const PLENTY_FACTOR = 0.2; // threshold multiplier when capacity is plentiful
const ENDGAME_THRESHOLD = 0.6; // threshold multiplier over the last orders
const ENDGAME_ORDERS = 3;
const BASE_SHARE = 0.9; // fraction of the room kept above cost
const SCARCITY_SHARE = 0.05; // share increase while capacity is scarce

function decide(m: Moment): string {
  const cost = COST_PER_UNIT * m.size;
  // No valid bid exists: not enough capacity, or ceiling not above cost.
  if (m.size > m.capacity || m.ceiling <= cost) return "pass";

  const room = m.ceiling - cost;
  const density = room / m.size;
  const ordersLeft = Math.max(1, 31 - m.order); // including this order
  // Capacity against the demand still to come (average order size is 3):
  // below 1 capacity is scarce, at or above 1 it is plentiful.
  const ratio = m.capacity / (3 * ordersLeft);
  const scarce = Math.max(0, 1 - ratio);

  let threshold =
    ratio < 1
      ? DENSITY_THRESHOLD * Math.pow(SCARCITY_EXPONENT, scarce)
      : DENSITY_THRESHOLD * PLENTY_FACTOR;
  if (ordersLeft <= ENDGAME_ORDERS) threshold *= ENDGAME_THRESHOLD;
  if (density < threshold) return "pass";

  // Light shading only (see note): keep most of the room, a little more
  // while capacity is scarce. Seat does not change the bid.
  void m.seat;
  const share = Math.min(0.95, BASE_SHARE + SCARCITY_SHARE * scarce);
  const bid = cost + Math.max(1, Math.round(share * room));
  return String(Math.min(m.ceiling, Math.max(cost + 1, bid)));
}

// --- I/O -------------------------------------------------------------------
// The arena runs this once per test: the test is the only file in /input and
// the answer goes to /output under the same name. For local testing the two
// paths may instead be given as command-line arguments.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

function main(): void {
  let inputPath = process.argv[2];
  let outputPath = process.argv[3];
  if (!inputPath) {
    const names = readdirSync("/input").filter((n) => n.endsWith(".in"));
    names.sort();
    inputPath = join("/input", names[0]);
    outputPath = join("/output", names[0].replace(/\.in$/, ".out"));
  }

  const text = readFileSync(inputPath, "utf8");
  const lines = text.split(/\r?\n/);
  const n = parseInt(lines[0].trim(), 10);
  const answers: string[] = [];
  for (let i = 0; i < n; i++) {
    const parts = lines[i + 1].trim().split(/\s+/).map(Number);
    answers.push(
      decide({
        order: parts[0],
        size: parts[1],
        ceiling: parts[2],
        capacity: parts[3],
        seat: parts[4],
      }),
    );
  }

  mkdirSync(join(outputPath, ".."), { recursive: true });
  writeFileSync(outputPath, answers.join("\n") + "\n");
}

main();
