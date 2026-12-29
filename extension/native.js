// Native dialogs are synchronous. Ask the isolated script only during its own click.
(() => {
  'use strict';
  if (window.top !== window) return;
  const prefix = 'jnu-community:';
  let armed = false;
  document.addEventListener(prefix+'begin', () => { armed = true; });
  document.addEventListener(prefix+'end', () => { armed = false; });
  for (const kind of ['confirm', 'alert']) {
    const original = window[kind];
    window[kind] = function(message) {
      if (armed && typeof message === 'string') {
        const query = new CustomEvent(prefix+kind, {detail:message, cancelable:true});
        if (!document.dispatchEvent(query)) return kind === 'confirm' ? true : undefined;
      }
      return original.apply(window, arguments);
    };
  }
})();
