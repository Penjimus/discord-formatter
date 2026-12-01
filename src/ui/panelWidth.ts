// Largeur des panneaux (étape 21, S49 à S52) : simple affichage, le document n'est jamais touché.
// La répartition est la part du panneau gauche, entre 0 et 1 : 0 = gauche masqué, 1 = droite masqué.

/** Moitié-moitié : à l'ouverture sans réglage gardé, et après un double-clic ou le bouton (S51). */
export const HALF_SHARE = 0.5;
/** Largeur minimale d'un panneau affiché, en pixels (S50). */
export const MIN_PANEL_PX = 300;
/** Largeur de la séparation entre les deux panneaux, en pixels. */
export const SEPARATOR_PX = 16;

const STORAGE_KEY = 'discord-formatter:largeur';

export type HiddenPanel = 'left' | 'right' | null;

/** Le panneau masqué, s'il y en a un. */
export function hiddenPanel(share: number): HiddenPanel {
  if (share <= 0) return 'left';
  if (share >= 1) return 'right';
  return null;
}

/** Relit une répartition gardée ; illisible ou absente : moitié-moitié (S52). */
export function readShare(raw: string | null): number {
  if (raw === null || raw.trim() === '') return HALF_SHARE;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) return HALF_SHARE;
  return value;
}

/**
 * Répartition d'après la position de la souris (S49, S50).
 * `x` : distance depuis le bord gauche de la zone des panneaux ; `width` : largeur de cette zone,
 * séparation comprise. Un panneau poussé sous la moitié de la largeur minimale se masque ;
 * sinon il garde au moins la largeur minimale.
 */
export function shareFromPointer(x: number, width: number): number {
  const usable = width - SEPARATOR_PX;
  if (usable <= 0) return HALF_SHARE;
  const left = x - SEPARATOR_PX / 2;
  if (left < MIN_PANEL_PX / 2) return 0;
  if (usable - left < MIN_PANEL_PX / 2) return 1;
  // Fenêtre trop étroite pour deux panneaux de largeur minimale : la limite est le milieu.
  const lowest = Math.min(MIN_PANEL_PX, usable / 2);
  const highest = Math.max(usable - MIN_PANEL_PX, usable / 2);
  const clamped = Math.min(Math.max(left, lowest), highest);
  return Math.round((clamped / usable) * 10000) / 10000;
}

/**
 * Colonnes de la zone des panneaux : gauche, séparation, droite.
 * La largeur minimale est aussi tenue quand la fenêtre change de taille (S52).
 */
export function columnsTemplate(share: number): string {
  const separator = `${SEPARATOR_PX}px`;
  const hidden = hiddenPanel(share);
  if (hidden === 'left') return `0px ${separator} minmax(0, 1fr)`;
  if (hidden === 'right') return `minmax(0, 1fr) ${separator} 0px`;
  const left = `clamp(${MIN_PANEL_PX}px, calc((100% - ${separator}) * ${share}), calc(100% - ${SEPARATOR_PX + MIN_PANEL_PX}px))`;
  return `${left} ${separator} minmax(0, 1fr)`;
}

/** Répartition gardée dans le navigateur ; mémoire bloquée : moitié-moitié, sans message (S52). */
export function loadShare(): number {
  try {
    return readShare(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return HALF_SHARE;
  }
}

/** Garde la répartition dans le navigateur ; un refus est ignoré (simple confort d'affichage). */
export function saveShare(share: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(share));
  } catch {
    // Mémoire bloquée ou pleine : la répartition vaut pour cette visite seulement.
  }
}
