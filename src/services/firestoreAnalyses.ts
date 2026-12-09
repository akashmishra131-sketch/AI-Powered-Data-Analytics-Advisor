import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  AIRecommendations,
  DatasetProfile,
  SavedAnalysisRecord,
} from '../types/analytics';

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

// Firestore rejects nested arrays (number[][]); flatten correlation matrix for storage
function serializeProfileForFirestore(profile: DatasetProfile): Record<string, unknown> {
  const { correlations, ...rest } = profile;
  const flatMatrix: number[] = [];
  for (const row of correlations.matrix) {
    for (const val of row) {
      flatMatrix.push(val);
    }
  }

  return stripUndefinedDeep({
    ...rest,
    fileName: profile.fileName.slice(0, 200),
    sheetName: profile.sheetName ? profile.sheetName.slice(0, 120) : undefined,
    sampleRows: profile.sampleRows.slice(0, 20),
    correlations: {
      columns: correlations.columns,
      matrixFlat: flatMatrix,
      topPairs: correlations.topPairs,
    },
  });
}

function deserializeProfileFromFirestore(raw: Record<string, unknown>): DatasetProfile {
  const corrRaw = (raw.correlations ?? {}) as {
    columns?: string[];
    matrix?: number[][];
    matrixFlat?: number[];
    topPairs?: DatasetProfile['correlations']['topPairs'];
  };

  const cols = corrRaw.columns ?? [];
  const n = cols.length;
  const matrix: number[][] = [];

  if (Array.isArray(corrRaw.matrix)) {
    for (const row of corrRaw.matrix) {
      matrix.push(row);
    }
  } else if (Array.isArray(corrRaw.matrixFlat) && n > 0) {
    for (let i = 0; i < n; i++) {
      matrix.push(corrRaw.matrixFlat.slice(i * n, (i + 1) * n));
    }
  }

  return {
    ...(raw as unknown as DatasetProfile),
    correlations: {
      columns: cols,
      matrix,
      topPairs: corrRaw.topPairs ?? [],
    },
  };
}

const inFlightProfileSyncs = new Map<string, Promise<void>>();

export async function ensureUserProfile(user: User): Promise<void> {
  const existingPromise = inFlightProfileSyncs.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const syncPromise = (async () => {
    const path = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);
    const displayName = (user.displayName || user.email || 'Analytics User').trim().slice(0, 120);
    const photoURL =
      user.photoURL && user.photoURL.trim().length > 0 && user.photoURL.trim().length <= 512
        ? user.photoURL.trim()
        : undefined;

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          const payload: Record<string, unknown> = {
            uid: user.uid,
            displayName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (photoURL) {
            payload.photoURL = photoURL;
          }
          tx.set(ref, payload);
        } else {
          const data = snap.data();
          const needsUpdate =
            data.displayName !== displayName || (photoURL && data.photoURL !== photoURL);
          if (needsUpdate) {
            const updates: Record<string, unknown> = {
              displayName,
              updatedAt: serverTimestamp(),
            };
            if (photoURL) {
              updates.photoURL = photoURL;
            }
            tx.update(ref, updates);
          }
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      inFlightProfileSyncs.delete(user.uid);
    }
  })();

  inFlightProfileSyncs.set(user.uid, syncPromise);
  return syncPromise;
}

export async function saveAnalysisToFirestore(
  uid: string,
  profile: DatasetProfile,
  recommendations: AIRecommendations | null,
  customTitle?: string
): Promise<string> {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const analysisId = `an_${Date.now()}_${randomSuffix}`;
  const path = `users/${uid}/analyses/${analysisId}`;

  const title = (customTitle || profile.fileName).trim().slice(0, 160) || 'Untitled Dataset';
  const fileName = profile.fileName.trim().slice(0, 200) || 'dataset.csv';

  const payload: Record<string, unknown> = {
    ownerId: uid,
    title,
    fileName,
    rowCount: Math.max(1, Math.round(profile.rowCount)),
    columnCount: Math.max(1, Math.round(profile.columnCount)),
    completenessPct: Number(Math.max(0, Math.min(100, profile.completenessPct)).toFixed(2)),
    hasRecommendations: Boolean(recommendations),
    profile: serializeProfileForFirestore(profile),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (profile.sheetName) {
    payload.sheetName = profile.sheetName.slice(0, 120);
  }
  if (recommendations) {
    payload.recommendations = stripUndefinedDeep(recommendations);
    if (recommendations.datasetOverview?.domainGuess) {
      payload.domainGuess = recommendations.datasetOverview.domainGuess.slice(0, 200);
    }
  }

  try {
    await setDoc(doc(db, 'users', uid, 'analyses', analysisId), payload);
    return analysisId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAnalysisRecommendations(
  uid: string,
  analysisId: string,
  recommendations: AIRecommendations
): Promise<void> {
  const path = `users/${uid}/analyses/${analysisId}`;
  try {
    const updates: Record<string, unknown> = {
      recommendations: stripUndefinedDeep(recommendations),
      hasRecommendations: true,
      updatedAt: serverTimestamp(),
    };
    if (recommendations.datasetOverview?.domainGuess) {
      updates.domainGuess = recommendations.datasetOverview.domainGuess.slice(0, 200);
    }
    await updateDoc(doc(db, 'users', uid, 'analyses', analysisId), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renameSavedAnalysis(
  uid: string,
  analysisId: string,
  newTitle: string
): Promise<void> {
  const trimmed = newTitle.trim().slice(0, 160);
  if (!trimmed) return;
  const path = `users/${uid}/analyses/${analysisId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'analyses', analysisId), {
      title: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listSavedAnalyses(uid: string): Promise<SavedAnalysisRecord[]> {
  const path = `users/${uid}/analyses`;
  try {
    const q = query(
      collection(db, 'users', uid, 'analyses'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    const records: SavedAnalysisRecord[] = snap.docs.map((d) => {
      const data = d.data();
      const createdTs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
      const updatedTs = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : createdTs;
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        title: String(data.title ?? data.fileName ?? 'Untitled'),
        fileName: String(data.fileName ?? 'dataset.csv'),
        sheetName: typeof data.sheetName === 'string' ? data.sheetName : undefined,
        domainGuess: typeof data.domainGuess === 'string' ? data.domainGuess : undefined,
        rowCount: Number(data.rowCount ?? 0),
        columnCount: Number(data.columnCount ?? 0),
        completenessPct: Number(data.completenessPct ?? 100),
        hasRecommendations: Boolean(data.hasRecommendations),
        profile: deserializeProfileFromFirestore((data.profile ?? {}) as Record<string, unknown>),
        recommendations: (data.recommendations as AIRecommendations | undefined) ?? null,
        createdAtMs: createdTs,
        updatedAtMs: updatedTs,
      };
    });

    return records.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteSavedAnalysis(uid: string, analysisId: string): Promise<void> {
  const path = `users/${uid}/analyses/${analysisId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'analyses', analysisId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
