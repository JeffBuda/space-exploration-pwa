/**
 * One-click Hack Bot snippets and the guide copy shown in the editor. Every snippet is a whole
 * freighter script (`main()` returns the one command a run chooses), so a player can inject one into
 * an empty editor and arm it, or lift its pieces into their own script.
 */
import { HACK_BOT_DWELL_SECONDS, HACK_BOT_MAX_RUNS_PER_SESSION } from '@/engine/hackBotConstants';

export interface HackBotPreset {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly code: string;
}

export interface HackGuideTip {
  readonly title: string;
  readonly body: string;
}

const SHUTTLE_CODE = [
  '# Shuttle: always fly the quickest lane out of the port, trading nothing.',
  'from pybot.v1.freighter import log, notes, route, trade',
  '',
  '',
  'def main():',
  '    best = None',
  '    for lane in route.lanes():',
  '        if best is None or lane.seconds < best.seconds:',
  '            best = lane',
  '    if best is None:',
  '        log.warn("no lane out of " + route.here())',
  '        return None',
  '    log.info("flying to " + best.name)',
  '    return route.depart(best.to)',
  '',
].join('\n');

const ROUND_TRIP_CODE = [
  '# Round trip: buy GOOD at the port you start from, sell it at the next port, fly home and repeat.',
  '# Needs a lane straight back, and a GOOD that both ports trade.',
  'from pybot.v1.freighter import log, notes, route, trade',
  '',
  'GOOD = "Fe"',
  'BATCH = 10',
  '',
  '',
  'def main():',
  '    here = route.here()',
  '    home = notes.read("home", "")',
  '    if home == "":',
  '        home = here',
  '        notes.write("home", home)',
  '    if here != home:',
  '        sale = trade.sell_all(GOOD)',
  '        if sale is not None:',
  '            return sale',
  '        if route.seconds_to(home) is not None:',
  '            return route.depart(home)',
  '        return None',
  '    if trade.held(GOOD) == 0 and trade.quote(GOOD) is not None:',
  '        return trade.buy(GOOD, BATCH)',
  '    lanes = route.lanes()',
  '    if len(lanes) == 0:',
  '        return None',
  '    return route.depart(lanes[0].to)',
  '',
].join('\n');

const PATIENT_SELLER_CODE = [
  '# Patient seller: carry GOOD from port to port and sell only when the bid beats what you paid by 5%.',
  'from pybot.v1.freighter import log, notes, route, trade',
  '',
  'GOOD = "Fe"',
  'BATCH = 10',
  'MARGIN = 1.05',
  '',
  '',
  'def main():',
  '    quote = trade.quote(GOOD)',
  '    held = trade.held(GOOD)',
  '    if held > 0 and quote is not None and quote.bid >= notes.read("paid", 0) * MARGIN:',
  '        return trade.sell_all(GOOD)',
  '    if held == 0 and quote is not None:',
  '        notes.write("paid", quote.ask)',
  '        return trade.buy(GOOD, BATCH)',
  '    lanes = route.lanes()',
  '    if len(lanes) == 0:',
  '        return None',
  '    step = notes.read("step", 0)',
  '    notes.write("step", step + 1)',
  '    return route.depart(lanes[step % len(lanes)].to)',
  '',
].join('\n');

const FILL_THE_HOLD_CODE = [
  '# Fill the hold: buy as much GOOD as fits, carry it to the next port that trades it, sell it, repeat.',
  'from pybot.v1.freighter import log, notes, route, trade',
  '',
  'GOOD = "Fe"',
  '',
  '',
  'def main():',
  '    here = route.here()',
  '    quote = trade.quote(GOOD)',
  '    if quote is not None and trade.held(GOOD) > 0 and notes.read("bought_at", "") != here:',
  '        return trade.sell_all(GOOD)',
  '    if quote is not None and trade.held(GOOD) == 0 and trade.free_space() > 0:',
  '        notes.write("bought_at", here)',
  '        return trade.buy(GOOD, trade.free_space())',
  '    best = None',
  '    for lane in route.lanes():',
  '        if best is None or lane.seconds < best.seconds:',
  '            best = lane',
  '    if best is None:',
  '        return None',
  '    return route.depart(best.to)',
  '',
].join('\n');

const PORT_WATCHER_CODE = [
  '# Port watcher: visit every neighbour in turn, log the price of GOOD at each stop, and never trade.',
  'from pybot.v1.freighter import log, notes, route, trade',
  '',
  'GOOD = "Fe"',
  '',
  '',
  'def main():',
  '    quote = trade.quote(GOOD)',
  '    if quote is None:',
  '        log.info(route.here() + " does not trade " + GOOD)',
  '    else:',
  '        log.info(route.here() + ": " + GOOD + " bid " + str(quote.bid) + " ask " + str(quote.ask))',
  '    lanes = route.lanes()',
  '    if len(lanes) == 0:',
  '        return None',
  '    step = notes.read("step", 0)',
  '    notes.write("step", step + 1)',
  '    return route.depart(lanes[step % len(lanes)].to)',
  '',
].join('\n');

const CLEAR_THE_HOLD_CODE = [
  '# Clear the hold: sell whatever the hold carries at the first port that trades it, then fly the quickest lane.',
  'from pybot.v1.freighter import log, notes, route, trade',
  '',
  '',
  'def main():',
  '    cargo = trade.cargo()',
  '    if cargo.qty > 0 and trade.quote(cargo.symbol) is not None:',
  '        return trade.sell_all(cargo.symbol)',
  '    best = None',
  '    for lane in route.lanes():',
  '        if best is None or lane.seconds < best.seconds:',
  '            best = lane',
  '    if best is None:',
  '        return None',
  '    return route.depart(best.to)',
  '',
].join('\n');

export const HACK_BOT_PRESETS: readonly HackBotPreset[] = [
  {
    id: 'shuttle',
    label: 'Shuttle',
    summary: 'Fly the quickest lane out of every port and trade nothing.',
    code: SHUTTLE_CODE,
  },
  {
    id: 'round-trip',
    label: 'Round trip',
    summary: 'Buy at your start port, sell at the next, fly home, repeat.',
    code: ROUND_TRIP_CODE,
  },
  {
    id: 'patient-seller',
    label: 'Patient seller',
    summary: 'Hold the cargo until a port pays 5% over the price you paid.',
    code: PATIENT_SELLER_CODE,
  },
  {
    id: 'fill-the-hold',
    label: 'Fill the hold',
    summary: 'Buy as much as fits, carry it to another port, sell it.',
    code: FILL_THE_HOLD_CODE,
  },
  {
    id: 'port-watcher',
    label: 'Port watcher',
    summary: 'Tour the neighbouring ports and log one commodity’s price at each.',
    code: PORT_WATCHER_CODE,
  },
  {
    id: 'clear-the-hold',
    label: 'Clear the hold',
    summary: 'Sell whatever the hold carries at the first port that buys it.',
    code: CLEAR_THE_HOLD_CODE,
  },
];

export const HACK_GUIDE_TIPS: readonly HackGuideTip[] = [
  {
    title: 'One run, one command',
    body: 'Each time a freighter runs, main() returns what it does next: trade.buy(...), trade.sell(...), trade.sell_all(...) or route.depart(...). Return None to wait.',
  },
  {
    title: 'When it runs',
    body: `A freighter runs its script after a ${String(HACK_BOT_DWELL_SECONDS / 60)}-minute dwell at each port. Buying or selling runs it again at once, up to ${String(HACK_BOT_MAX_RUNS_PER_SESSION)} runs a visit, and then it waits out the dwell.`,
  },
  {
    title: 'Remember with notes',
    body: 'A run starts fresh. To remember something for the next run, keep it in notes: notes.write("step", 3), then notes.read("step", 0) later.',
  },
  {
    title: 'Who gets the money',
    body: 'Pick where the trades settle above the script: the bot keeps it, you skim the profit, or the trades go through your own account. Your own account can run out of credits.',
  },
  {
    title: 'If it stops',
    body: 'A refused command, or a mistake in the script, stops that bot at its port and shows the reason and the line. Fix the script and press Arm / Commit to start it again.',
  },
];
