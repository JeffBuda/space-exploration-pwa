/**
 * Default Freighter Bot script using `pybot.v1.freighter`. It documents the whole route, hop by hop, in the script
 * that drives the freighter, and uses only explicit imports.
 */
export const DEFAULT_FREIGHTER_SOURCE = `# Freighter loop route: 3 hops, 5h 10m of flight per lap.
#
#   hop 1: Sol -> Alpha Centauri       4.3 ly   2h 10m
#   hop 2: Alpha Centauri -> Barnard   2.1 ly   1h 05m
#   hop 3: Barnard -> Sol              5.9 ly   1h 55m
#
# Trade: buys 12 IRON at Sol and sells all of it at Barnard.
from pybot.v1.freighter import log, route, trade

STOPS = ["sol", "alpha-centauri", "barnard"]
BUY_AT = "sol"
SELL_AT = "barnard"
GOOD = "IRON"
BATCH = 12


def next_stop(here):
    return STOPS[(STOPS.index(here) + 1) % len(STOPS)]


def main():
    here = route.here()
    if here == SELL_AT and trade.held(GOOD) > 0:
        return trade.sell_all(GOOD)
    if here == BUY_AT and trade.held(GOOD) == 0:
        return trade.buy(GOOD, BATCH)
    target = next_stop(here)
    log.info("leaving " + here + " for " + target)
    return route.depart(target)
`;
