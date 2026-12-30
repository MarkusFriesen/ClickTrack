import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import {
  categoryIdOf,
  loadEditableCategories,
  loadEditableCategoriesForDisplay,
  mayManageBackup,
  mayOfferEditing,
  requireBackupRight,
  requireEditable,
} from './access';

/** A ChurchTools that answers the two requests the rights are read with. */
const churchTools = (permissions: unknown, whoami: unknown = { id: 7 }) =>
  ({
    get: async (path: string) => {
      const answer = path === '/permissions/global' ? permissions : whoami;
      if (answer instanceof Error) throw answer;
      return answer;
    },
  }) as unknown as ChurchToolsClient;
const rights = (edit: unknown) => ({ churchservice: { 'view songcategory': [0, 1, 2], 'edit songcategory': edit } });
const status = (code: number) => (err: unknown) => (err as { status?: number }).status === code;

test('category id: a number or digits, and 0 counts', () => {
  assert.equal(categoryIdOf({ id: 3 }), 3);
  assert.equal(categoryIdOf({ id: '3' }), 3);
  assert.equal(categoryIdOf({ id: 0 }), 0);
  for (const none of [undefined, null, {}, { id: null }, { id: '' }, { id: -1 }, { id: 1.5 }, 'x'])
    assert.equal(categoryIdOf(none), null);
});

test('only the edit right counts, not the view right', async () => {
  assert.deepEqual([...(await loadEditableCategories(churchTools(rights([0, 2]))))], [0, 2]);
  assert.equal((await loadEditableCategories(churchTools(rights([])))).size, 0);
  assert.equal((await loadEditableCategories(churchTools({}))).size, 0);
  assert.equal((await loadEditableCategories(churchTools(rights(true)))).size, 0);
});

test('an expired login (empty rights of the anonymous person) is a 401, not "not allowed"', async () => {
  const expired = churchTools(rights([]), { id: -1 });
  await assert.rejects(loadEditableCategories(expired), status(401));
  await assert.rejects(loadEditableCategoriesForDisplay(expired), status(401));
});

test('a change needs the right for the category of this song', () => {
  requireEditable(new Set([0, 2]), 2);
  requireEditable(new Set([0, 2]), 0);
  assert.throws(() => requireEditable(new Set([0, 2]), 1), status(403));
  assert.throws(() => requireEditable(new Set([0, 2]), null), status(403));
  assert.throws(() => requireEditable(new Set(), 0), status(403));
});

test('unreadable rights: editing is offered, but a change is refused', async (t) => {
  t.mock.method(console, 'error', () => undefined);
  const broken = churchTools(new Error('status 500'));
  assert.equal(await loadEditableCategoriesForDisplay(broken), null);
  await assert.rejects(loadEditableCategories(broken));
});

test('the editor is offered by category, or to everyone with some edit right when the category is unknown', () => {
  assert.equal(mayOfferEditing(new Set([2]), 2), true);
  assert.equal(mayOfferEditing(new Set([2]), 1), false);
  assert.equal(mayOfferEditing(new Set([2]), null), true);
  assert.equal(mayOfferEditing(new Set(), null), false);
  assert.equal(mayOfferEditing(null, 1), true);
});

/** Rights as ChurchTools states them: the admin right, and the song categories someone may see and edit. */
const manager = (admin: unknown, view: number[], edit: number[]) =>
  churchTools({
    churchcore: { 'administer settings': admin },
    churchservice: { 'view songcategory': view, 'edit songcategory': edit },
  });

test('the backup is for administrators and people who may edit every song category they see', async () => {
  assert.equal(await mayManageBackup(manager(true, [], [])), true);
  assert.equal(await mayManageBackup(manager(false, [0, 1, 2], [2, 1, 0])), true);
  assert.equal(await mayManageBackup(manager(false, [0, 1, 2], [1, 2])), false);
  assert.equal(await mayManageBackup(manager(false, [0, 1, 2], [])), false);
  assert.equal(await mayManageBackup(manager(false, [], [])), false);
  assert.equal(await mayManageBackup(manager('yes', [1], [])), false);
  assert.equal(await mayManageBackup(churchTools({})), false);
});

test('without the right the backup is refused; an expired login leads to the sign-in page', async () => {
  await requireBackupRight(manager(true, [1], []));
  await assert.rejects(requireBackupRight(manager(false, [1, 2], [1])), status(403));
  await assert.rejects(requireBackupRight(churchTools(rights([]), { id: -1 })), status(401));
  await assert.rejects(requireBackupRight(churchTools(new Error('status 500'))));
});
