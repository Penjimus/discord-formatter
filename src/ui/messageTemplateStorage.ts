// Modèles de messages dans la mémoire du navigateur (localStorage), export et import par fichier.
// Rien ne quitte l'ordinateur (SPEC.md §7, S45, S48).
import { decodeStoredTemplates, encodeTemplates, type MessageTemplate } from '../core/messageTemplates';

const STORAGE_KEY = 'discord-formatter:modeles';
/** Nom du fichier téléchargé par « Exporter » (S48). */
export const EXPORT_FILE_NAME = 'modeles-discord-formatter.json';
/** Au-delà, le fichier choisi n'est pas un fichier de modèles : il est refusé sans être lu. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function loadTemplates(): MessageTemplate[] {
  try {
    return decodeStoredTemplates(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

/** Enregistre la liste ; renvoie faux si le navigateur l'a refusée (S45). */
export function saveTemplates(list: MessageTemplate[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, encodeTemplates(list));
    return true;
  } catch {
    return false;
  }
}

/** Télécharge le fichier des modèles sur l'ordinateur. */
export function downloadTemplates(list: MessageTemplate[]): void {
  const blob = new Blob([encodeTemplates(list)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = EXPORT_FILE_NAME;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Contenu du fichier choisi, ou `null` s'il est trop gros ou illisible. */
export async function readChosenFile(file: File): Promise<string | null> {
  if (file.size > MAX_FILE_BYTES) return null;
  try {
    return await file.text();
  } catch {
    return null;
  }
}
