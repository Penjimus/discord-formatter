// Modèles de messages (étape 20, SPEC.md S44 à S48) : liste, fichier d'export et lecture tolérante.
// Fonctions pures : la mémoire du navigateur et les fichiers sont gérés par l'interface
// (src/ui/messageTemplateStorage.ts). Comme le brouillon, un modèle garde le texte de droite
// tel quel, pas le document : rien n'est perdu (S12), même une syntaxe non reconnue.
// À ne pas confondre avec les « modèles de mention » (`ID_USER`…, étape 5).

export interface MessageTemplate {
  /** Nom choisi par l'utilisateur, sans espaces au bord. */
  name: string;
  /** Texte de droite, exactement tel qu'il était. */
  text: string;
}

export type TemplateError = 'empty-name' | 'empty-text' | 'name-taken';

export type TemplateResult =
  | { ok: true; templates: MessageTemplate[] }
  | { ok: false; error: TemplateError };

/** Lecture d'un fichier : refusé en entier, ou modèles lisibles et nombre de modèles écartés. */
export type TemplateFileResult =
  | { ok: true; templates: MessageTemplate[]; skipped: number }
  | { ok: false };

/** Que faire des noms déjà présents à l'import (une seule question, S48). */
export type ImportMode = 'replace' | 'keep-both';

/** Marque du fichier, pour reconnaître un fichier de modèles de l'appli. */
const FILE_FORMAT = 'discord-formatter-modeles';
/** Numéro de format, pour reconnaître un fichier d'une autre forme. */
const FILE_VERSION = 1;

/** Deux noms sont les mêmes sans tenir compte des majuscules ni des espaces au bord (S44). */
function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Ordre alphabétique, sans tenir compte des majuscules ni des accents. */
function sorted(list: MessageTemplate[]): MessageTemplate[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || (a.name < b.name ? -1 : 1));
}

export function findTemplate(list: MessageTemplate[], name: string): MessageTemplate | undefined {
  return list.find((template) => sameName(template.name, name));
}

/** Enregistre le texte sous ce nom ; un nom déjà pris remplace le modèle (mise à jour, S44). */
export function saveTemplate(list: MessageTemplate[], name: string, text: string): TemplateResult {
  const cleanName = name.trim();
  if (cleanName === '') return { ok: false, error: 'empty-name' };
  if (text === '') return { ok: false, error: 'empty-text' };
  const others = list.filter((template) => !sameName(template.name, cleanName));
  return { ok: true, templates: sorted([...others, { name: cleanName, text }]) };
}

/** Change le nom d'un modèle ; son texte n'est pas touché (S47). */
export function renameTemplate(list: MessageTemplate[], oldName: string, newName: string): TemplateResult {
  const cleanName = newName.trim();
  if (cleanName === '') return { ok: false, error: 'empty-name' };
  const taken = list.some((template) => !sameName(template.name, oldName) && sameName(template.name, cleanName));
  if (taken) return { ok: false, error: 'name-taken' };
  const renamed = list.map((template) => (sameName(template.name, oldName) ? { ...template, name: cleanName } : template));
  return { ok: true, templates: sorted(renamed) };
}

export function deleteTemplate(list: MessageTemplate[], name: string): MessageTemplate[] {
  return list.filter((template) => !sameName(template.name, name));
}

/** « Nom (2) », ou le numéro suivant libre. */
function freeName(list: MessageTemplate[], name: string): string {
  let number = 2;
  while (findTemplate(list, `${name} (${number})`)) number += 1;
  return `${name} (${number})`;
}

/** Noms des modèles à importer qui existent déjà (pour la question unique, S48). */
export function conflictingNames(list: MessageTemplate[], incoming: MessageTemplate[]): string[] {
  return list.filter((template) => incoming.some((other) => sameName(other.name, template.name)))
    .map((template) => template.name);
}

/** Ajoute les modèles importés ; aucun modèle existant n'est effacé sauf, avec « Remplacer », celui de même nom. */
export function importTemplates(list: MessageTemplate[], incoming: MessageTemplate[], mode: ImportMode): MessageTemplate[] {
  let result = [...list];
  for (const template of incoming) {
    if (!findTemplate(result, template.name)) {
      result.push(template);
    } else if (mode === 'replace') {
      result = [...deleteTemplate(result, template.name), template];
    } else {
      result.push({ ...template, name: freeName(result, template.name) });
    }
  }
  return sorted(result);
}

/** Texte enregistré dans le navigateur, et aussi contenu du fichier exporté (lisible, une entrée par ligne). */
export function encodeTemplates(list: MessageTemplate[]): string {
  const templates = list.map(({ name, text }) => ({ name, text }));
  return JSON.stringify({ format: FILE_FORMAT, version: FILE_VERSION, templates }, null, 2);
}

/** Lit un fichier de modèles : autre type ou illisible → refusé ; modèles abîmés → écartés et comptés. */
export function readTemplateFile(content: string): TemplateFileResult {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    return { ok: false };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { ok: false };
  const record = data as Record<string, unknown>;
  if (record.format !== FILE_FORMAT || record.version !== FILE_VERSION || !Array.isArray(record.templates)) {
    return { ok: false };
  }
  let templates: MessageTemplate[] = [];
  let skipped = 0;
  for (const entry of record.templates as unknown[]) {
    const template = readEntry(entry);
    if (!template) {
      skipped += 1;
    } else {
      // Deux fois le même nom dans le fichier : le second devient « Nom (2) ».
      const name = findTemplate(templates, template.name) ? freeName(templates, template.name) : template.name;
      templates = [...templates, { name, text: template.text }];
    }
  }
  return { ok: true, templates: sorted(templates), skipped };
}

/** Un modèle du fichier, ou rien s'il est abîmé (nom ou texte absent, vide ou d'un autre type). */
function readEntry(entry: unknown): MessageTemplate | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const { name, text } = entry as Record<string, unknown>;
  if (typeof name !== 'string' || typeof text !== 'string') return null;
  if (name.trim() === '' || text === '') return null;
  return { name: name.trim(), text };
}

/** Relit les modèles gardés dans le navigateur ; absents ou illisibles : aucun modèle. */
export function decodeStoredTemplates(stored: string | null): MessageTemplate[] {
  if (!stored) return [];
  const result = readTemplateFile(stored);
  return result.ok ? result.templates : [];
}
