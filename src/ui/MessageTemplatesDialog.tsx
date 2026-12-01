// Fenêtre des modèles de messages (étape 20, SPEC.md S44 à S48) : enregistrer le message en cours,
// utiliser, renommer, supprimer, exporter et importer. Les règles de la liste sont dans le cœur
// (src/core/messageTemplates.ts) ; chaque changement est enregistré tout de suite dans le navigateur.
import { useEffect, useRef, useState } from 'react';
import {
  conflictingNames,
  deleteTemplate,
  findTemplate,
  importTemplates,
  readTemplateFile,
  renameTemplate,
  saveTemplate,
  type ImportMode,
  type MessageTemplate,
  type TemplateResult,
} from '../core/messageTemplates';
import { downloadTemplates, loadTemplates, readChosenFile, saveTemplates } from './messageTemplateStorage';
import { useTexts } from './i18n/language';

interface Props {
  /** Texte de droite en cours. */
  currentText: string;
  /** Utiliser un modèle : son texte remplace le texte en cours (S46). */
  onUse(text: string): void;
  onClose(): void;
}

/** Question en attente de réponse (une seule à la fois). */
type Pending =
  | { kind: 'replace-template'; name: string }
  | { kind: 'use'; template: MessageTemplate }
  | { kind: 'delete'; name: string }
  | { kind: 'import'; templates: MessageTemplate[]; skipped: number; conflicts: string[] };

interface Status {
  error: boolean;
  text: string;
}

export function MessageTemplatesDialog({ currentText, onUse, onClose }: Props) {
  const [templates, setTemplates] = useState<MessageTemplate[]>(loadTemplates);
  const [name, setName] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [renaming, setRenaming] = useState<{ name: string; value: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const texts = useTexts();
  const t = texts.messageTemplates;

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  /** Enregistre la nouvelle liste ; si le navigateur refuse, rien ne change (S45). */
  function store(list: MessageTemplate[], success: string): boolean {
    if (!saveTemplates(list)) {
      setStatus({ error: true, text: t.storageRefused });
      return false;
    }
    setTemplates(list);
    setStatus({ error: false, text: success });
    return true;
  }

  function apply(result: TemplateResult, success: string): boolean {
    if (!result.ok) {
      setStatus({ error: true, text: t.errors[result.error] });
      return false;
    }
    return store(result.templates, success);
  }

  function saveCurrent(confirmed: boolean) {
    const existing = findTemplate(templates, name);
    if (existing && !confirmed) {
      setPending({ kind: 'replace-template', name: existing.name });
      return;
    }
    if (apply(saveTemplate(templates, name, currentText), t.saved(name.trim()))) setName('');
  }

  function pickTemplate(template: MessageTemplate, confirmed: boolean) {
    if (currentText !== '' && !confirmed) {
      setPending({ kind: 'use', template });
      return;
    }
    onUse(template.text);
    onClose();
  }

  function confirmRename() {
    if (!renaming) return;
    if (apply(renameTemplate(templates, renaming.name, renaming.value), t.renamed(renaming.value.trim()))) setRenaming(null);
  }

  async function chooseFile(file: File | undefined) {
    if (!file) return;
    const content = await readChosenFile(file);
    const result = content === null ? { ok: false as const } : readTemplateFile(content);
    if (!result.ok) {
      setStatus({ error: true, text: t.fileRefused });
      return;
    }
    if (result.templates.length === 0) {
      setStatus({ error: true, text: t.nothingToImport(result.skipped) });
      return;
    }
    const conflicts = conflictingNames(templates, result.templates);
    if (conflicts.length > 0) {
      setPending({ kind: 'import', templates: result.templates, skipped: result.skipped, conflicts });
    } else {
      finishImport(result.templates, result.skipped, 'keep-both');
    }
  }

  function finishImport(incoming: MessageTemplate[], skipped: number, mode: ImportMode) {
    store(importTemplates(templates, incoming, mode), t.imported(incoming.length, skipped));
  }

  /** Réponse à la question en attente : `null` = Annuler. */
  function answer(choice: ImportMode | 'yes' | null) {
    const question = pending;
    setPending(null);
    setStatus(null);
    if (!question || choice === null) return;
    if (question.kind === 'replace-template') saveCurrent(true);
    else if (question.kind === 'use') pickTemplate(question.template, true);
    else if (question.kind === 'delete') store(deleteTemplate(templates, question.name), t.deleted(question.name));
    else if (choice !== 'yes') finishImport(question.templates, question.skipped, choice);
  }

  const busy = pending !== null;

  return (
    <dialog
      ref={dialogRef}
      className="timestamp-dialog templates-dialog"
      aria-label={t.title}
      onCancel={(event) => {
        event.preventDefault();
        if (pending) setPending(null);
        else if (renaming) setRenaming(null);
        else onClose();
      }}
    >
      <h3>{t.title}</h3>
      <p className="timestamp-help">{t.help}</p>

      <form
        className="templates-save"
        onSubmit={(event) => {
          event.preventDefault();
          saveCurrent(false);
        }}
      >
        <label>
          {t.nameLabel}
          <input type="text" value={name} autoFocus disabled={busy} maxLength={200}
            onChange={(event) => setName(event.target.value)} />
        </label>
        <button type="submit" className="style-button is-primary"
          disabled={busy || name.trim() === '' || currentText === ''}
          title={currentText === '' ? t.errors['empty-text'] : undefined}>
          {t.save}
        </button>
      </form>

      {pending && (
        <div className="templates-confirm" role="alert">
          <p>{questionText(pending, t)}</p>
          {pending.kind === 'import' && <ul>{pending.conflicts.map((conflict) => <li key={conflict}>{conflict}</li>)}</ul>}
          <div className="timestamp-actions">
            <button type="button" className="style-button" onClick={() => answer(null)}>{t.cancel}</button>
            {pending.kind === 'import' ? (
              <>
                <button type="button" className="style-button" onClick={() => answer('keep-both')}>{t.keepBoth}</button>
                <button type="button" className="style-button is-primary" onClick={() => answer('replace')}>{t.replace}</button>
              </>
            ) : (
              <button type="button" className="style-button is-primary" autoFocus onClick={() => answer('yes')}>
                {pending.kind === 'delete' ? t.delete : t.replace}
              </button>
            )}
          </div>
        </div>
      )}

      {status && !pending && (
        <p className={status.error ? 'timestamp-error' : 'templates-status'} role="status">{status.text}</p>
      )}

      {templates.length === 0 ? (
        <p className="templates-empty">{t.empty}</p>
      ) : (
        <ul className="templates-list">
          {templates.map((template) => (
            <li key={template.name} className="templates-item">
              {renaming?.name === template.name ? (
                <form className="templates-rename" onSubmit={(event) => { event.preventDefault(); confirmRename(); }}>
                  <input type="text" value={renaming.value} autoFocus maxLength={200} aria-label={t.newName}
                    onChange={(event) => setRenaming({ name: template.name, value: event.target.value })} />
                  <button type="submit" className="style-button is-primary">{t.confirmRename}</button>
                  <button type="button" className="style-button" onClick={() => setRenaming(null)}>{t.cancel}</button>
                </form>
              ) : (
                <>
                  <span className="templates-name" title={template.name}>{template.name}</span>
                  <span className="templates-excerpt" title={firstLine(template.text)}>{firstLine(template.text)}</span>
                  <span className="templates-buttons">
                    <button type="button" className="style-button is-primary" disabled={busy}
                      onClick={() => pickTemplate(template, false)}>{t.use}</button>
                    <button type="button" className="style-button" disabled={busy}
                      onClick={() => { setStatus(null); setRenaming({ name: template.name, value: template.name }); }}>
                      {t.rename}
                    </button>
                    <button type="button" className="style-button" disabled={busy}
                      onClick={() => setPending({ kind: 'delete', name: template.name })}>{t.delete}</button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="timestamp-actions templates-footer">
        <button type="button" className="style-button" disabled={busy || templates.length === 0}
          title={t.exportTitle} onClick={() => downloadTemplates(templates)}>{t.export}</button>
        <button type="button" className="style-button" disabled={busy}
          title={t.importTitle} onClick={() => fileRef.current?.click()}>{t.import}</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden
          onChange={(event) => {
            void chooseFile(event.target.files?.[0]);
            event.target.value = '';
          }} />
        <button type="button" className="style-button templates-close" onClick={onClose}>{t.close}</button>
      </div>
    </dialog>
  );
}

function questionText(pending: Pending, t: ReturnType<typeof useTexts>['messageTemplates']): string {
  switch (pending.kind) {
    case 'replace-template': return t.confirmReplaceTemplate(pending.name);
    case 'use': return t.confirmUse(pending.template.name);
    case 'delete': return t.confirmDelete(pending.name);
    case 'import': return t.importConflict(pending.conflicts.length);
  }
}

/** Début du message, pour reconnaître le modèle dans la liste. */
function firstLine(text: string): string {
  return text.split('\n').find((line) => line.trim() !== '') ?? '';
}
