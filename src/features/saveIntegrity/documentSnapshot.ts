import type { DocumentRef, Project } from "../../model/types";

export interface DocumentSnapshot {
  target: DocumentRef;
  state: DocumentRef;
}

/**
 * Captures document fields before a save materializes derived files so a
 * validation failure or write conflict can restore the live project exactly.
 * Document objects keep their identities because the store, panels and
 * renderer hold references to them.
 */
export function snapshotProjectDocuments(project: Project): DocumentSnapshot[] {
  return project.documents.map((document) => ({
    target: document,
    state: structuredClone(document),
  }));
}

export function restoreProjectDocuments(snapshots: readonly DocumentSnapshot[]): void {
  for (const { target, state } of snapshots) {
    for (const key of Object.keys(target) as (keyof DocumentRef)[]) delete target[key];
    Object.assign(target, state);
  }
}
