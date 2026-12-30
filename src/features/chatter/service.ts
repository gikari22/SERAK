import { randomUUID } from "node:crypto";
import { getDb, type DbOrTx } from "@/db";
import { recordNotes } from "@/db/schema";
import type { UserRole } from "@/shared/constants/roles";
import { isDemoMode } from "@/shared/lib/demo";
import { ValidationError } from "@/shared/lib/errors";
import type { ActiveEmployeeSession } from "@/shared/lib/rbac";
import {
  assertCanAccessChatterEntity,
  canManageInternalNotes,
  mapRawNoteToTimelineItem,
  resolveEntityAuthorizationTarget,
} from "@/features/chatter/queries";
import { addRecordNoteSchema } from "@/features/chatter/schemas";
import type { ChatterNoteTimelineItem } from "@/features/chatter/types";

export function enforceServerInternalFlag(
  actorRole: UserRole,
  requestedIsInternal?: boolean,
): boolean {
  if (!canManageInternalNotes(actorRole)) {
    return false;
  }
  return Boolean(requestedIsInternal);
}

export async function addRecordNote(
  actor: ActiveEmployeeSession,
  rawInput: unknown,
  executor?: DbOrTx,
): Promise<ChatterNoteTimelineItem> {
  const parsed = addRecordNoteSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Data catatan tidak valid.",
    );
  }

  const { entityType, entityId, body, isInternal } = parsed.data;

  const target = await resolveEntityAuthorizationTarget(
    entityType,
    entityId,
    actor,
    executor,
  );
  assertCanAccessChatterEntity(actor, target);

  const safeIsInternal = enforceServerInternalFlag(actor.role, isInternal);

  if (isDemoMode() && !executor) {
    const now = new Date();
    return mapRawNoteToTimelineItem({
      id: randomUUID(),
      entityType,
      entityId,
      authorId: actor.id,
      authorNik: actor.nik,
      authorName: actor.fullName,
      authorRole: actor.role,
      body,
      isInternal: safeIsInternal,
      createdAt: now,
    });
  }

  const db = executor ?? getDb();
  const [inserted] = await db
    .insert(recordNotes)
    .values({
      entityType,
      entityId,
      authorId: actor.id,
      body,
      isInternal: safeIsInternal,
    })
    .returning({
      id: recordNotes.id,
      entityType: recordNotes.entityType,
      entityId: recordNotes.entityId,
      authorId: recordNotes.authorId,
      body: recordNotes.body,
      isInternal: recordNotes.isInternal,
      createdAt: recordNotes.createdAt,
    });

  if (!inserted) {
    throw new Error("Gagal menyimpan catatan chatter.");
  }

  return mapRawNoteToTimelineItem({
    id: inserted.id,
    entityType: inserted.entityType,
    entityId: inserted.entityId,
    authorId: inserted.authorId,
    authorNik: actor.nik,
    authorName: actor.fullName,
    authorRole: actor.role,
    body: inserted.body,
    isInternal: inserted.isInternal,
    createdAt: inserted.createdAt,
  });
}
