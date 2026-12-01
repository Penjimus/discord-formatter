// Étape 20 : modèles de messages (SPEC.md S44 à S48).
import { describe, expect, it } from 'vitest';
import { ESC, ZERO_WIDTH_SPACE } from '../../src/core/characters';
import {
  conflictingNames,
  decodeStoredTemplates,
  deleteTemplate,
  encodeTemplates,
  findTemplate,
  importTemplates,
  readTemplateFile,
  renameTemplate,
  saveTemplate,
  type MessageTemplate,
} from '../../src/core/messageTemplates';

const text = (list: MessageTemplate[]) => list.map((template) => `${template.name}=${template.text}`);

describe('Enregistrer un modèle (S44)', () => {
  it('le modèle garde le texte exactement, syntaxe inconnue et caractères invisibles compris', () => {
    const message = `\`\`\`ansi\n${ESC}[1;31mrouge${ESC}[0m\n\`\`\`\n**1**${ZERO_WIDTH_SPACE}*2* <:perso:123> ||x`;
    const result = saveTemplate([], 'Annonce', message);
    expect(result).toEqual({ ok: true, templates: [{ name: 'Annonce', text: message }] });
  });

  it('la liste est rangée par ordre alphabétique, sans tenir compte des majuscules ni des accents', () => {
    let list: MessageTemplate[] = [];
    for (const name of ['zèbre', 'Été', 'abc', 'Bonjour']) {
      const result = saveTemplate(list, name, 'x');
      if (!result.ok) throw new Error(result.error);
      list = result.templates;
    }
    expect(list.map((template) => template.name)).toEqual(['abc', 'Bonjour', 'Été', 'zèbre']);
  });

  it('les espaces au bord du nom sont retirés', () => {
    expect(saveTemplate([], '  Annonce  ', 'x')).toEqual({ ok: true, templates: [{ name: 'Annonce', text: 'x' }] });
  });

  it('un nom vide est refusé', () => {
    expect(saveTemplate([], '   ', 'x')).toEqual({ ok: false, error: 'empty-name' });
  });

  it('un texte vide est refusé', () => {
    expect(saveTemplate([], 'Annonce', '')).toEqual({ ok: false, error: 'empty-text' });
  });

  it('un nom déjà pris (majuscules, espaces au bord) remplace le modèle : mise à jour', () => {
    const list = [{ name: 'Annonce', text: 'ancien' }, { name: 'Règles', text: 'r' }];
    expect(findTemplate(list, ' annonce ')?.name).toBe('Annonce');
    const result = saveTemplate(list, ' annonce ', 'nouveau');
    expect(result.ok && text(result.templates)).toEqual(['annonce=nouveau', 'Règles=r']);
  });

  it('la liste d\'origine n\'est pas modifiée', () => {
    const list = [{ name: 'A', text: 'a' }];
    saveTemplate(list, 'B', 'b');
    expect(list).toEqual([{ name: 'A', text: 'a' }]);
  });
});

describe('Renommer et supprimer (S47)', () => {
  const list = [{ name: 'Annonce', text: 'a' }, { name: 'Règles', text: 'r' }];

  it('renommer garde le texte et range la liste', () => {
    const result = renameTemplate(list, 'Règles', ' Accueil ');
    expect(result.ok && text(result.templates)).toEqual(['Accueil=r', 'Annonce=a']);
  });

  it('changer seulement les majuscules du nom est permis', () => {
    const result = renameTemplate(list, 'Annonce', 'ANNONCE');
    expect(result.ok && text(result.templates)).toEqual(['ANNONCE=a', 'Règles=r']);
  });

  it('un nom vide est refusé', () => {
    expect(renameTemplate(list, 'Annonce', ' ')).toEqual({ ok: false, error: 'empty-name' });
  });

  it('un nom déjà pris par un autre modèle est refusé', () => {
    expect(renameTemplate(list, 'Annonce', 'règles')).toEqual({ ok: false, error: 'name-taken' });
  });

  it('supprimer retire seulement ce modèle', () => {
    expect(text(deleteTemplate(list, 'Annonce'))).toEqual(['Règles=r']);
  });
});

describe('Mémoire du navigateur (S45)', () => {
  it('aller-retour exact', () => {
    const list = [{ name: 'Annonce', text: `**a**${ZERO_WIDTH_SPACE}\n${ESC}[0m` }, { name: 'Règles', text: 'r' }];
    expect(decodeStoredTemplates(encodeTemplates(list))).toEqual(list);
  });

  for (const stored of [null, '', 'pas du JSON', '42', '[]', '{"format":"autre","version":1,"templates":[]}']) {
    it(`${JSON.stringify(stored)} → aucun modèle`, () => {
      expect(decodeStoredTemplates(stored)).toEqual([]);
    });
  }
});

describe('Fichier exporté et relu (S48)', () => {
  const list = [{ name: 'Annonce', text: '**a**' }, { name: 'Règles', text: `${ESC}[1m` }];

  it('le fichier relu redonne les modèles à l\'identique', () => {
    expect(readTemplateFile(encodeTemplates(list))).toEqual({ ok: true, templates: list, skipped: 0 });
  });

  it('le fichier est lisible par une personne (une entrée par ligne)', () => {
    expect(encodeTemplates(list).split('\n').length).toBeGreaterThan(3);
  });

  for (const content of ['', 'pas du JSON', '42', 'null', '[]', '{"templates":[]}',
    '{"format":"autre","version":1,"templates":[]}',
    '{"format":"discord-formatter-modeles","version":99,"templates":[]}',
    '{"format":"discord-formatter-modeles","version":1,"templates":"x"}']) {
    it(`${JSON.stringify(content)} → fichier refusé`, () => {
      expect(readTemplateFile(content)).toEqual({ ok: false });
    });
  }

  it('fichier en partie abîmé : modèles lisibles gardés, les autres comptés', () => {
    const content = JSON.stringify({
      format: 'discord-formatter-modeles',
      version: 1,
      templates: [
        { name: 'Bon', text: 'b' },
        { name: '', text: 'nom vide' },
        { name: 'Vide', text: '' },
        { name: 'Pas de texte' },
        { name: 12, text: 'x' },
        'n\'importe quoi',
        null,
        { name: '  Autre ', text: 'a' },
      ],
    });
    expect(readTemplateFile(content)).toEqual({
      ok: true,
      templates: [{ name: 'Autre', text: 'a' }, { name: 'Bon', text: 'b' }],
      skipped: 6,
    });
  });

  it('un fichier vide de modèles est accepté (rien à importer)', () => {
    expect(readTemplateFile(encodeTemplates([]))).toEqual({ ok: true, templates: [], skipped: 0 });
  });

  it('noms en double dans le fichier lui-même : le second devient « Nom (2) »', () => {
    const content = JSON.stringify({
      format: 'discord-formatter-modeles',
      version: 1,
      templates: [{ name: 'A', text: '1' }, { name: 'a', text: '2' }],
    });
    const result = readTemplateFile(content);
    expect(result.ok && text(result.templates)).toEqual(['A=1', 'a (2)=2']);
  });
});

describe('Importer (S48)', () => {
  const mine = [{ name: 'Annonce', text: 'mien' }, { name: 'Règles', text: 'r' }];
  const incoming = [{ name: 'annonce', text: 'fichier' }, { name: 'Accueil', text: 'acc' }];

  it('les noms déjà présents sont listés (une seule question)', () => {
    expect(conflictingNames(mine, incoming)).toEqual(['Annonce']);
    expect(conflictingNames(mine, [{ name: 'Nouveau', text: 'n' }])).toEqual([]);
  });

  it('« Remplacer » : les miens portant le même nom sont écrasés, les nouveaux ajoutés', () => {
    expect(text(importTemplates(mine, incoming, 'replace'))).toEqual(['Accueil=acc', 'annonce=fichier', 'Règles=r']);
  });

  it('« Garder les deux » : ceux du fichier deviennent « Nom (2) »', () => {
    expect(text(importTemplates(mine, incoming, 'keep-both')))
      .toEqual(['Accueil=acc', 'Annonce=mien', 'annonce (2)=fichier', 'Règles=r']);
  });

  it('« Garder les deux » : le numéro suivant libre est pris', () => {
    const list = [{ name: 'A', text: '1' }, { name: 'A (2)', text: '2' }];
    expect(text(importTemplates(list, [{ name: 'A', text: '3' }], 'keep-both'))).toEqual(['A=1', 'A (2)=2', 'A (3)=3']);
  });

  it('aucun modèle existant n\'est effacé par un import', () => {
    const result = importTemplates(mine, [{ name: 'Nouveau', text: 'n' }], 'replace');
    expect(text(result)).toEqual(['Annonce=mien', 'Nouveau=n', 'Règles=r']);
  });
});
