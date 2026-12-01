// Séparation entre les deux panneaux (étape 21) : à faire glisser à la souris (S49, S50),
// double-clic pour revenir à moitié-moitié (S51). Pas de réglage au clavier (choix de l'utilisateur).
import { useRef, type PointerEvent, type RefObject } from 'react';
import { useTexts } from './i18n/language';
import { shareFromPointer } from './panelWidth';

type Props = {
  /** La zone des deux panneaux, qui sert de repère à la position de la souris. */
  areaRef: RefObject<HTMLElement | null>;
  /** Pendant le glissement : nouvelle répartition, pas encore gardée. */
  onMove: (share: number) => void;
  /** Souris lâchée après un glissement : répartition à garder. */
  onRelease: (share: number) => void;
  onReset: () => void;
};

export function PanelSeparator({ areaRef, onMove, onRelease, onReset }: Props) {
  const texts = useTexts();
  // Glissement en cours, et dernière répartition (null tant que la souris n'a pas bougé).
  const dragging = useRef(false);
  const latest = useRef<number | null>(null);

  const shareAt = (event: PointerEvent<HTMLDivElement>): number | null => {
    const area = areaRef.current;
    if (!area) return null;
    const box = area.getBoundingClientRect();
    return shareFromPointer(event.clientX - box.left, box.width);
  };

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragging.current = true;
    latest.current = null;
    document.body.classList.add('is-resizing-panels');
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const share = shareAt(event);
    if (share === null) return;
    latest.current = share;
    onMove(share);
  };

  // Un simple clic, sans mouvement, ne change rien.
  const finish = () => {
    if (!dragging.current) return;
    dragging.current = false;
    document.body.classList.remove('is-resizing-panels');
    if (latest.current !== null) onRelease(latest.current);
  };

  return (
    <div className="panel-separator" role="separator" aria-orientation="vertical"
      aria-label={texts.panels.separator} title={texts.panels.separatorTitle}
      onPointerDown={start} onPointerMove={move} onPointerUp={finish} onLostPointerCapture={finish}
      onDoubleClick={onReset}>
      <span className="panel-separator-grip" aria-hidden="true" />
    </div>
  );
}
