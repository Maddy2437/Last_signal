/**
 * Phaser 3.90.0 has two DOM-listener teardown omissions, exposed by the
 * real-browser lifecycle tests. Apply a version-locked, idempotent patch
 * to the installed entry points, without runtime monkey-patching globals.
 * Reassess both fixes when upgrading Phaser.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../node_modules/phaser/', import.meta.url);
const metadata = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
if (metadata.version !== '3.90.0') {
  throw new Error('Re-evaluate the lifecycle patch for Phaser ' + metadata.version);
}

const visibilityBefore = `    window.onblur = function ()
    {
        eventEmitter.emit(Events.BLUR);
    };

    window.onfocus = function ()
    {
        eventEmitter.emit(Events.FOCUS);
    };`;
const visibilityAfter = `    var onBlur = function ()
    {
        eventEmitter.emit(Events.BLUR);
    };

    var onFocus = function ()
    {
        eventEmitter.emit(Events.FOCUS);
    };

    window.addEventListener('blur', onBlur, false);
    window.addEventListener('focus', onFocus, false);

    eventEmitter.once(Events.DESTROY, function ()
    {
        if (hiddenVar)
        {
            document.removeEventListener(hiddenVar, onChange, false);
        }

        window.removeEventListener('blur', onBlur, false);
        window.removeEventListener('focus', onFocus, false);
    });`;

const mouseBefore = `        target.removeEventListener('mouseout', this.onMouseOut);

        if (window)`;
const mouseAfter = `        target.removeEventListener('mouseout', this.onMouseOut);
        target.removeEventListener('wheel', this.onMouseWheel);

        if (window)`;

function replaceOnce(source, before, after, filename) {
  // The distribution mixes CRLF module source and LF bundle framing.
  for (const ending of ['\r\n', '\n']) {
    const oldBlock = before.replaceAll('\n', ending);
    const newBlock = after.replaceAll('\n', ending);
    if (source.includes(newBlock)) return source;
    const first = source.indexOf(oldBlock);
    if (first >= 0) {
      if (source.indexOf(oldBlock, first + oldBlock.length) !== -1) {
        throw new Error('Ambiguous Phaser patch in ' + filename);
      }
      return source.replace(oldBlock, newBlock);
    }
  }
  throw new Error('Unexpected Phaser source in ' + filename);
}

for (const [filename, visibility, mouse] of [
  ['src/core/VisibilityHandler.js', true, false],
  ['src/input/mouse/MouseManager.js', false, true],
  ['dist/phaser.esm.js', true, true],
  ['dist/phaser.js', true, true],
]) {
  const file = new URL(filename, root);
  const original = readFileSync(file, 'utf8');
  let patched = original;
  if (visibility) patched = replaceOnce(patched, visibilityBefore, visibilityAfter, filename);
  if (mouse) patched = replaceOnce(patched, mouseBefore, mouseAfter, filename);
  if (patched !== original) writeFileSync(file, patched);
}

console.log('Phaser 3.90.0 DOM-listener teardown patch verified.');
