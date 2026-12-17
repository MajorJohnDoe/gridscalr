import { LOCAL_LIBRARY_MAX_SETS, normalizeSha256 } from "../../../model/assets";
import type { ContentResource, ToolSet } from "../../../model/types";
import {
  applyLibraryLoad,
  createLibrarySnapshot,
  markLibraryUnavailable,
  markLibraryPersisted,
  recordLibraryError,
  snapshotView,
  type LibrarySnapshot,
} from "../model/libraryState";
import type {
  LibraryCommitRequest,
  LibraryCommitResult,
  LibraryErrorCode,
  LibraryLoadData,
  ToolLibraryRepository,
} from "../model/libraryPort";
import { collectSetsAssetHashes, inspectSetResourceReferences } from "../model/resources";
import { checkResourceBudgets } from "../model/storageBudget";
import {
  clearLegacyFallbackSnapshot,
  readLegacyFallbackMeta,
  readLegacyLocalToolSets,
  writeLegacyFallbackSnapshot,
  writeLegacyLocalToolSets,
} from "../../../io/toolChestLibrary";
import { indexDbAvailable } from "./toolLibraryDb";
import {
  legacyFallbackRepository,
  selectToolLibraryRepository,
  type LocalStorageToolLibraryRepository,
} from "./resourceStore";
import { errorCode, mergeProposedResources } from "./libraryHelpers";

/**
 * Async load/write boundary and in-memory snapshot for the computer Tool Chest
 * library (ADR 0019). Synchronous UI reads come from the snapshot; writes
 * update it and are persisted through the repository port. The no-IndexedDB
 * fallback initializes synchronously from legacy localStorage so existing
 * local-set workflows keep working unchanged.
 */

type SaveResult = { ok: true } | { ok: false; reason: LibraryErrorCode };

export interface LocalLibraryMutation {
  sets?: readonly ToolSet[];
  addResources?: readonly ContentResource[];
  removeResourceHashes?: readonly string[];
}

let snapshot: LibrarySnapshot = createLibrarySnapshot();
let activeRepository: ToolLibraryRepository | null = null;
let initializePromise: Promise<void> | null = null;
let writeChain: Promise<LibraryCommitResult> = Promise.resolve({ ok: true });
let lastWriteResult: LibraryCommitResult = { ok: true };
/** True when the active localStorage fallback came from an IndexedDB failure. */
let fallbackFromIndexedDb = false;
const changeListeners = new Set<() => void>();
const errorListeners = new Set<(reason: LibraryErrorCode) => void>();

function notify(): void {
  for (const listener of changeListeners) {
    try {
      listener();
    } catch {
      // A paint listener must never break a storage operation.
    }
  }
}

function emitError(reason: LibraryErrorCode): void {
  for (const listener of errorListeners) {
    try {
      listener(reason);
    } catch {
      // Error reporting is best-effort; the snapshot carries lastError too.
    }
  }
}

function bootstrapFallbackSync(): void {
  if (indexDbAvailable() || activeRepository) return;
  const repo = selectToolLibraryRepository();
  activeRepository = repo;
  if (repo.kind() === "localstorage") {
    const legacy = readLegacyLocalToolSets();
    applyLibraryLoad(snapshot, {
      sets: legacy.sets,
      resources: [],
      droppedSets: legacy.dropped,
      migrated: false,
      storage: "localstorage",
    });
  } else {
    markLibraryUnavailable(snapshot, "unavailable", "unavailable");
  }
}

bootstrapFallbackSync();

export function initializeLocalLibrary(
  repository?: ToolLibraryRepository,
  options: { reset?: boolean } = {},
): Promise<void> {
  if (options.reset || repository) {
    if (options.reset) {
      snapshot = createLibrarySnapshot();
      writeChain = Promise.resolve({ ok: true });
      lastWriteResult = { ok: true };
    }
    fallbackFromIndexedDb = false;
    activeRepository = repository ?? null;
    initializePromise = null;
    if (!activeRepository) bootstrapFallbackSync();
  }
  if (!activeRepository) activeRepository = selectToolLibraryRepository();
  if (options.reset && activeRepository.kind() !== "indexeddb") {
    if (activeRepository.kind() === "localstorage") {
      const legacy = readLegacyLocalToolSets();
      applyLibraryLoad(snapshot, {
        sets: legacy.sets,
        resources: [],
        droppedSets: legacy.dropped,
        migrated: false,
        storage: "localstorage",
      });
    } else {
      markLibraryUnavailable(snapshot, "unavailable", "unavailable");
    }
    return Promise.resolve();
  }
  if (initializePromise) return initializePromise;
  const repo = activeRepository!;
  initializePromise = (async () => {
    try {
      const data = await repo.load();
      // Mutations are refused until the snapshot is initialized, so the loaded
      // sets always win over the empty pre-load snapshot.
      applyLibraryLoad(snapshot, data);
    } catch (error) {
      const reason = errorCode(error);
      if (repo.kind() === "indexeddb") {
        const fallback = legacyFallbackRepository();
        fallbackFromIndexedDb = true;
        try {
          const data: LibraryLoadData = await fallback.load();
          applyLibraryLoad(snapshot, data);
          snapshot.lastError = reason;
          activeRepository = fallback;
        } catch {
          markLibraryUnavailable(snapshot, "unavailable", reason);
          activeRepository = fallback;
        }
      } else {
        markLibraryUnavailable(snapshot, repo.kind(), reason);
      }
    }
    notify();
  })();
  return initializePromise;
}

export function resetLocalLibraryForTests(repository?: ToolLibraryRepository): void {
  snapshot = createLibrarySnapshot();
  activeRepository = repository ?? null;
  initializePromise = null;
  writeChain = Promise.resolve({ ok: true });
  lastWriteResult = { ok: true };
  fallbackFromIndexedDb = false;
  if (!repository) bootstrapFallbackSync();
  notify();
}

export function localLibrarySnapshotView() {
  return snapshotView(snapshot);
}

export function localLibraryStorageKind(): string {
  return snapshot.storage;
}

export function localLibraryLastError(): LibraryErrorCode | null {
  return snapshot.lastError;
}

export function localLibrarySets(): ToolSet[] {
  if (!snapshot.initialized && indexDbAvailable()) void initializeLocalLibrary();
  return structuredClone(snapshot.sets);
}

export function localLibraryResources(): ContentResource[] {
  if (!snapshot.initialized && indexDbAvailable()) void initializeLocalLibrary();
  return structuredClone(snapshot.resources);
}

export function onLocalLibraryChange(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

export function onLocalLibraryError(listener: (reason: LibraryErrorCode) => void): () => void {
  errorListeners.add(listener);
  return () => errorListeners.delete(listener);
}

export function flushLocalLibrary(): Promise<LibraryCommitResult> {
  const current = writeChain;
  return current.then(() => lastWriteResult);
}

function deletedSetIds(previous: readonly ToolSet[], next: readonly ToolSet[]): string[] {
  const nextIds = new Set(next.map((set) => set.id));
  return previous.map((set) => set.id).filter((id) => !nextIds.has(id));
}

function revertSnapshot(
  previous: { sets: ToolSet[]; resources: ContentResource[]; writeRevision: number },
  opRevision: number,
  reason: LibraryErrorCode,
): void {
  snapshot.lastError = reason;
  if (snapshot.writeRevision === opRevision) {
    snapshot.sets = previous.sets;
    snapshot.resources = previous.resources;
    snapshot.writeRevision = previous.writeRevision;
  }
  notify();
  emitError(reason);
}

function enqueuePersist(
  request: LibraryCommitRequest,
  previous: { sets: ToolSet[]; resources: ContentResource[]; writeRevision: number },
  opRevision: number,
): Promise<LibraryCommitResult> {
  const run = async (): Promise<LibraryCommitResult> => {
    await initializeLocalLibrary();
    const repo = activeRepository;
    if (!repo) {
      revertSnapshot(previous, opRevision, "unavailable");
      return { ok: false, reason: "unavailable" };
    }
    const hasResources =
      Boolean(request.resources?.length) || collectSetsAssetHashes(request.sets).length > 0;
    if (repo.kind() !== "indexeddb") {
      if (hasResources) {
        revertSnapshot(previous, opRevision, "unavailable");
        return { ok: false, reason: "unavailable" };
      }
      const legacy = writeLegacyFallbackSnapshot(
        request.sets,
        deletedSetIds(previous.sets, request.sets),
      );
      if (!legacy.ok) {
        const reason = legacy.reason as LibraryErrorCode;
        revertSnapshot(previous, opRevision, reason);
        return { ok: false, reason };
      }
      snapshot.storage = "localstorage";
      snapshot.persistedRevision = Math.max(snapshot.persistedRevision, opRevision);
      notify();
      return { ok: true };
    }
    let result: LibraryCommitResult;
    try {
      result = await repo.commit(request);
    } catch (error) {
      result = { ok: false, reason: errorCode(error) };
    }
    if (!result.ok) {
      if (
        (result.reason === "quota" || result.reason === "unavailable") &&
        !hasResources &&
        !(request.resources?.length ?? 0)
      ) {
        const legacy = writeLegacyFallbackSnapshot(
          request.sets,
          deletedSetIds(previous.sets, request.sets),
        );
        if (legacy.ok) {
          snapshot.storage = "localstorage";
          snapshot.lastError = result.reason;
          snapshot.persistedRevision = Math.max(snapshot.persistedRevision, opRevision);
          notify();
          return { ok: true };
        }
      }
      revertSnapshot(previous, opRevision, result.reason);
      return result;
    }
    // A successful commit makes any fallback snapshot stale; clear it.
    clearLegacyFallbackSnapshot();
    snapshot.persistedRevision = Math.max(snapshot.persistedRevision, opRevision);
    if (snapshot.writeRevision === opRevision) snapshot.lastError = null;
    notify();
    return { ok: true };
  };
  writeChain = writeChain
    .then(async () => {
      const result = await run();
      lastWriteResult = result;
      return result;
    })
    .catch((error) => {
      const reason = errorCode(error);
      lastWriteResult = { ok: false, reason };
      return lastWriteResult;
    });
  writeChain.catch(() => undefined);
  return writeChain;
}

/**
 * Applies one local library mutation: validates limits/budgets, updates the
 * in-memory snapshot and persists through the repository port. In the
 * localStorage fallback the write is synchronous and its failure is returned
 * without changing the snapshot.
 */
export function applyLocalLibraryMutation(mutation: LocalLibraryMutation): SaveResult {
  if (!activeRepository) {
    if (!snapshot.initialized) bootstrapFallbackSync();
    if (!activeRepository) activeRepository = selectToolLibraryRepository();
  }
  if (!snapshot.initialized) {
    // Never compute or commit from the empty pre-load snapshot: an early
    // mutation would otherwise replace the sets the load is about to return.
    if (!initializePromise) void initializeLocalLibrary();
    return { ok: false, reason: "pending" };
  }
  const nextSets =
    mutation.sets !== undefined
      ? structuredClone([...mutation.sets])
      : structuredClone(snapshot.sets);
  if (nextSets.length > LOCAL_LIBRARY_MAX_SETS) return { ok: false, reason: "limit" };
  const addResources = mutation.addResources ?? [];
  const removeSet = new Set(
    (mutation.removeResourceHashes ?? [])
      .map((hash) => normalizeSha256(hash))
      .filter((hash): hash is string => hash !== null),
  );
  const proposedResources = mergeProposedResources(snapshot.resources, addResources, removeSet);
  const violation = checkResourceBudgets(nextSets, proposedResources);
  if (violation) return { ok: false, reason: violation.code };
  const repo = activeRepository!;
  if (repo.kind() !== "indexeddb") {
    if (
      addResources.length ||
      removeSet.size ||
      collectSetsAssetHashes(nextSets).length ||
      inspectSetResourceReferences(nextSets).hasResourceReferences ||
      proposedResources.length
    ) {
      return { ok: false, reason: "unavailable" };
    }
    if (snapshot.storage === "unavailable") return { ok: false, reason: "unavailable" };
    const trackFallback = fallbackFromIndexedDb || readLegacyFallbackMeta().present;
    const legacy = trackFallback
      ? writeLegacyFallbackSnapshot(nextSets, deletedSetIds(snapshot.sets, nextSets))
      : writeLegacyLocalToolSets(nextSets);
    if (!legacy.ok) return { ok: false, reason: legacy.reason as LibraryErrorCode };
    snapshot.sets = nextSets;
    snapshot.writeRevision += 1;
    snapshot.persistedRevision = snapshot.writeRevision;
    snapshot.lastError = null;
    notify();
    return { ok: true };
  }
  const previous = {
    sets: snapshot.sets,
    resources: snapshot.resources,
    writeRevision: snapshot.writeRevision,
  };
  snapshot.sets = nextSets;
  snapshot.resources = proposedResources;
  snapshot.writeRevision += 1;
  const opRevision = snapshot.writeRevision;
  notify();
  void enqueuePersist(
    {
      sets: structuredClone(nextSets),
      resources: structuredClone(addResources),
      removeResourceHashes: [...removeSet],
    },
    previous,
    opRevision,
  );
  return { ok: true };
}

export function markLocalLibraryPersistedForTest(): void {
  markLibraryPersisted(snapshot);
}

export function recordLocalLibraryErrorForTest(reason: LibraryErrorCode): void {
  recordLibraryError(snapshot, reason);
  notify();
}

export type { LocalStorageToolLibraryRepository };
