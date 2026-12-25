import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickBeamerScreen } from './beamerWindow';

const screen = (isPrimary: boolean) => ({ isPrimary, availLeft: 0, availTop: 0, availWidth: 1, availHeight: 1 });

test('the beamer goes to the second screen, never onto the stage', () => {
  const [main, second] = [screen(true), screen(false)];
  assert.equal(pickBeamerScreen({ screens: [main, second], currentScreen: main }), second);
  assert.equal(pickBeamerScreen({ screens: [main, second], currentScreen: second }), main);
  assert.equal(pickBeamerScreen({ screens: [main], currentScreen: main }), null);
});
