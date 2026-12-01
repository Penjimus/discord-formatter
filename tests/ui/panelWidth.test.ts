// Étape 21 : largeur des panneaux réglable (S49 à S52).
import { describe, expect, it } from 'vitest';
import {
  columnsTemplate, HALF_SHARE, hiddenPanel, MIN_PANEL_PX, readShare, SEPARATOR_PX, shareFromPointer,
} from '../../src/ui/panelWidth';

// Zone des panneaux de 1216 px : 1200 px pour les panneaux, 16 px pour la séparation.
const WIDTH = 1200 + SEPARATOR_PX;
/** Position de la souris qui donne `left` pixels au panneau gauche. */
const at = (left: number) => left + SEPARATOR_PX / 2;

describe('S49 : faire glisser la séparation', () => {
  it('au milieu : moitié-moitié', () => {
    expect(shareFromPointer(at(600), WIDTH)).toBe(0.5);
  });

  it('dans les deux sens', () => {
    expect(shareFromPointer(at(900), WIDTH)).toBe(0.75);
    expect(shareFromPointer(at(400), WIDTH)).toBeCloseTo(1 / 3, 4);
  });
});

describe('S50 : largeur minimale, puis panneau masqué', () => {
  it('un panneau affiché garde au moins la largeur minimale', () => {
    expect(shareFromPointer(at(200), WIDTH)).toBe(MIN_PANEL_PX / 1200);
    expect(shareFromPointer(at(1000), WIDTH)).toBe(1 - MIN_PANEL_PX / 1200);
  });

  it('poussé plus loin vers un bord, le panneau se masque', () => {
    expect(shareFromPointer(at(MIN_PANEL_PX / 2 - 1), WIDTH)).toBe(0);
    expect(shareFromPointer(at(1200 - MIN_PANEL_PX / 2 + 1), WIDTH)).toBe(1);
    expect(shareFromPointer(-50, WIDTH)).toBe(0);
    expect(shareFromPointer(WIDTH + 50, WIDTH)).toBe(1);
  });

  it('quel panneau est masqué', () => {
    expect(hiddenPanel(0)).toBe('left');
    expect(hiddenPanel(1)).toBe('right');
    expect(hiddenPanel(0.5)).toBeNull();
  });

  it('les colonnes masquent le bon panneau', () => {
    expect(columnsTemplate(0)).toBe(`0px ${SEPARATOR_PX}px minmax(0, 1fr)`);
    expect(columnsTemplate(1)).toBe(`minmax(0, 1fr) ${SEPARATOR_PX}px 0px`);
  });

  it('panneaux affichés : la largeur minimale est tenue même si la fenêtre change de taille', () => {
    const columns = columnsTemplate(0.6);
    expect(columns).toContain(`clamp(${MIN_PANEL_PX}px,`);
    expect(columns).toContain('* 0.6)');
    expect(columns).toContain(`calc(100% - ${SEPARATOR_PX + MIN_PANEL_PX}px)`);
  });

  it('fenêtre trop étroite pour deux panneaux : la limite est le milieu', () => {
    const narrow = 500 + SEPARATOR_PX;
    expect(shareFromPointer(200 + SEPARATOR_PX / 2, narrow)).toBe(HALF_SHARE);
    expect(shareFromPointer(300 + SEPARATOR_PX / 2, narrow)).toBe(HALF_SHARE);
  });
});

describe('S52 : répartition gardée, relue sans risque', () => {
  it('une répartition lisible est retrouvée, panneau masqué compris', () => {
    expect(readShare('0.65')).toBe(0.65);
    expect(readShare('0')).toBe(0);
    expect(readShare('1')).toBe(1);
  });

  it('absente ou illisible : moitié-moitié', () => {
    for (const raw of [null, '', '  ', 'abc', 'NaN', '-0.2', '1.5', 'Infinity', '{"share":0.3}']) {
      expect(readShare(raw)).toBe(HALF_SHARE);
    }
  });
});
