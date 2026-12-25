import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GamePhase, GameState } from '@/engine/gameStateMachine.types';
import { describeShipStatus } from './shipStatus';

const base = createInitialGameState('ship-status-seed');
const at = (overrides: Partial<GameState>): GameState => ({ ...base, ...overrides });
const solBody = (base.universeBodies.sol ?? [])[0];

describe('describeShipStatus', () => {
  it('says the ship is in a star system, offers a scan until it is done, and explains what waits', () => {
    const unscanned = describeShipStatus(
      at({ gamePhase: 'STAR_SYSTEM_HUB', scannedSystemIds: [] })
    );
    expect(unscanned?.label).toBe('In star system');
    expect(unscanned?.place).toMatch(/unscanned/);
    expect(unscanned?.canDo).toContain('Scan System');
    expect(unscanned?.notFromHere.join(' ')).toMatch(/dock at the Spaceport/);
    const scanned = describeShipStatus(
      at({ gamePhase: 'STAR_SYSTEM_HUB', scannedSystemIds: ['sol'] })
    );
    expect(scanned?.canDo).not.toContain('Scan System');
    expect(scanned?.canDo).toContain('Back to Spaceport');
  });

  it('names a system with no Spaceport as unable to trade', () => {
    const portless = Object.values(base.universeNodes).find((node) => !node.hasSpaceport);
    const status = describeShipStatus(
      at({ gamePhase: 'STAR_SYSTEM_HUB', currentLocationId: portless?.id ?? 'sol' })
    );
    expect(status?.notFromHere.join(' ')).toMatch(/no Spaceport/);
    expect(status?.canDo).not.toContain('Back to Spaceport');
  });

  it('treats every docked screen as Docked and says Begin Transit undocks', () => {
    for (const gamePhase of [
      'SPACEPORT_WELCOME',
      'SPACEPORT_MARKET',
      'SPACEPORT_JOB_BOARD',
      'SPACEPORT_BANK',
    ] as const) {
      const status = describeShipStatus(at({ gamePhase }));
      expect(status?.label).toBe('Docked');
      expect(status?.chartNote).toMatch(/undocks for you/);
    }
  });

  it('shows the body the ship orbits, Scan before it is scanned and Land after', () => {
    const orbit = (scannedBodyIds: string[]) =>
      describeShipStatus(
        at({ gamePhase: 'ORBITING_BODY', selectedBodyId: solBody.id, scannedBodyIds })
      );
    expect(orbit([])?.canDo[0]).toBe('Scan');
    expect(orbit([solBody.id])?.canDo[0]).toBe('Land');
    expect(orbit([])?.place).toContain(solBody.name);
  });

  it('marks mining as a caution and explains a blocked departure', () => {
    const mining = describeShipStatus(
      at({ gamePhase: 'LANDED_MINING', selectedBodyId: solBody.id })
    );
    expect(mining?.tone).toBe('caution');
    expect(mining?.canDo).toContain('Begin Transit');
    const building = describeShipStatus(
      at({
        gamePhase: 'LANDED_MINING',
        selectedBodyId: solBody.id,
        colonyEstablishments: [
          {
            bodyId: solBody.id,
            progressSeconds: 5,
            establishedAtElapsedSeconds: 0,
          },
        ],
      })
    );
    expect(building?.canDo).not.toContain('Begin Transit');
    expect(building?.chartNote).toMatch(/forfeit/);
  });

  it('reports the lane being flown, and an ambush as danger', () => {
    const activeHop = {
      fromNodeId: 'sol',
      toNodeId: base.revealedNodeIds[1],
      remainingSeconds: 60,
      energyCost: 3,
    };
    const flying = describeShipStatus(at({ gamePhase: 'IN_TRANSIT', activeHop }));
    expect(flying?.label).toBe('Under warp');
    expect(flying?.place).toMatch(/→/);
    const ambushed = describeShipStatus(at({ gamePhase: 'PIRATE_LOSS', activeHop }));
    expect(ambushed?.tone).toBe('danger');
    expect(ambushed?.canDo).toEqual(['Continue Transit']);
  });

  it('has nothing to say off the map', () => {
    for (const gamePhase of ['INSTALL_GATE', 'MINIGAME', 'END_GAME'] as GamePhase[]) {
      expect(describeShipStatus(at({ gamePhase }))).toBeNull();
    }
  });
});
