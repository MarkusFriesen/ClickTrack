import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { describeError, fetchWhoAmI, getStatus } from './churchtools';
import { HttpError } from './http';

type Permissions = Record<string, Record<string, unknown> | undefined> | null;

/**
 * Who may create, change, delete and restore tracks: people who may upload files to the song in ChurchTools. That is
 * the right "edit songcategory" for the song's category (`GET /permissions/global`, a list of category ids), the same
 * right EventSongDownloaderJs asks for before it uploads a song file.
 */

/** A song's category id. 0 is a valid id and must not get lost; null: ChurchTools did not say. */
export function categoryIdOf(category: unknown): number | null {
  const raw = typeof category === 'object' && category !== null ? (category as { id?: unknown }).id : null;
  const id = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  return typeof id === 'number' && Number.isInteger(id) && id >= 0 ? id : null;
}

function categoriesOf(rights: Permissions, right: 'view songcategory' | 'edit songcategory'): Set<number> {
  const ids = rights?.churchservice?.[right];
  return new Set(
    Array.isArray(ids) ? ids.map((id) => categoryIdOf({ id })).filter((id): id is number => id !== null) : [],
  );
}

/**
 * With an expired login ChurchTools does not answer 401 when asked for the rights, but 200 with the (empty) rights of
 * the anonymous user (id -1). That must lead to the sign-in page, not count as "not allowed".
 */
async function requireSignedIn(client: ChurchToolsClient): Promise<void> {
  const { id } = await fetchWhoAmI(client);
  if (typeof id !== 'number' || id <= 0) throw new HttpError(401, 'unauthenticated');
}

/** The song categories the signed-in person may edit. Read afresh each time, so a changed right counts at once. */
export async function loadEditableCategories(client: ChurchToolsClient): Promise<Set<number>> {
  const editable = categoriesOf(await client.get<Permissions>('/permissions/global'), 'edit songcategory');
  if (editable.size === 0) await requireSignedIn(client);
  return editable;
}

/**
 * Who may see all clicktracks, download their backup and restore one: ChurchTools administrators ("administer
 * settings"), and people who may edit songs in every song category they see. ChurchTools has no single right for
 * managing songs, only the one per category.
 */
export async function mayManageBackup(client: ChurchToolsClient): Promise<boolean> {
  const rights = await client.get<Permissions>('/permissions/global');
  if (rights?.churchcore?.['administer settings'] === true) return true;
  const editable = categoriesOf(rights, 'edit songcategory');
  if (editable.size === 0) {
    await requireSignedIn(client);
    return false;
  }
  return [...categoriesOf(rights, 'view songcategory')].every((id) => editable.has(id));
}

/** Guards the backup: 403 unless mayManageBackup. */
export async function requireBackupRight(client: ChurchToolsClient): Promise<void> {
  if (!(await mayManageBackup(client)))
    throw new HttpError(403, 'Only ChurchTools administrators and people who may edit all songs can use the backup');
}

/** Guards every change to a track: 403 unless the person may edit the song's category. An unknown category is a no. */
export function requireEditable(editable: ReadonlySet<number>, categoryId: number | null): void {
  if (categoryId === null || !editable.has(categoryId))
    throw new HttpError(403, 'Only people who may upload files for this song in ChurchTools can change its track');
}

/** The rights for showing or hiding the editor; null when they cannot be read (saving checks them again anyway). */
export async function loadEditableCategoriesForDisplay(client: ChurchToolsClient): Promise<Set<number> | null> {
  try {
    return await loadEditableCategories(client);
  } catch (err) {
    if (getStatus(err) === 401) throw err;
    console.error(`[access] could not read the song rights: ${describeError(err)}`);
    return null;
  }
}

/** Whether to offer editing a song. When rights or category are unknown it is offered: saving still checks strictly. */
export function mayOfferEditing(editable: ReadonlySet<number> | null, categoryId: number | null): boolean {
  if (editable === null) return true;
  return categoryId === null ? editable.size > 0 : editable.has(categoryId);
}
