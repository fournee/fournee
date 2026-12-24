/* kitchen · page spacing in the panel (optional)
   Sliders for the distances an app's own layout uses: between sections, inside cards, and so on. Fournée doesn't decide
   what those are; the app names them, and its CSS reads them as variables. Not part of recipe.json.
   Used by KitchenSteps.mount({ spacing }): a Spacing section at the end of Fontdant, saved by the same one Publish.
     fields: [{ key, label, help?, def, min, max, step? }]   in rem; the page gets --sp-<key>
     store:  KitchenSpacing.store(adapter, { key? }) or your own { load() → values, publish(values) }, both promises
     target? the element the variables go on (the page's <html>), prefix? ('sp')
   mount(el, opts) → { ready, draft(), published(), pending(), publish(), discard(), paintLook(values) } */
(function (root) {
  'use strict';
  var clone = function (v) { return JSON.parse(JSON.stringify(v)); };

  /* every field, in range; anything missing or not a number gets its default */
  function clean(fields, values) {
    var out = {};
    fields.forEach(function (f) {
      var raw = values && values[f.key], v = raw == null || raw === '' ? NaN : Number(raw);
      out[f.key] = isFinite(v) ? Math.min(f.max, Math.max(f.min, v)) : f.def;
    });
    return out;
  }
  /* the same values as CSS, for an app's build or first paint */
  function css(fields, values, prefix) {
    var v = clean(fields, values);
    return ':root { ' + fields.map(function (f) { return '--' + (prefix || 'sp') + '-' + f.key + ': ' + v[f.key] + 'rem;'; }).join(' ') + ' }';
  }
  function store(adapter, sopts) {
    var key = (sopts && sopts.key) || 'spacing';
    return {
      load: function () { return Promise.resolve(adapter.get(key)).then(function (raw) { try { return JSON.parse(raw) || {}; } catch (e) { return {}; } }); },
      publish: function (values) { return Promise.resolve(adapter.set(key, JSON.stringify(values))); },
    };
  }

  function mount(el, opts) {
    var fields = opts.fields, target = opts.target || document.documentElement, prefix = opts.prefix || 'sp';
    var draft = clean(fields, {}), published = clone(draft), rows = {};
    el.classList.add('mise-space');
    fields.forEach(function (f) {
      var row = document.createElement('label'); row.className = 'mise-space__row'; if (f.help) row.title = f.help;
      row.innerHTML = '<span></span><input type="range"><output></output>'; row.firstChild.textContent = f.label;
      var i = row.querySelector('input'); i.min = f.min; i.max = f.max; i.step = f.step || 0.25; i.setAttribute('data-space', f.key);
      i.addEventListener('input', function () { draft[f.key] = Number(i.value); paint(); if (opts.onChange) opts.onChange(clone(draft)); });
      rows[f.key] = row; el.appendChild(row);
    });
    // the page only, no state: hold to compare paints "before" with it
    function paintLook(v) { fields.forEach(function (f) { target.style.setProperty('--' + prefix + '-' + f.key, v[f.key] + 'rem'); }); }
    function paint() {
      paintLook(draft);
      fields.forEach(function (f) {
        var px = Math.round(draft[f.key] * 16) + 'px', i = rows[f.key].querySelector('input');
        i.value = draft[f.key]; i.setAttribute('aria-valuetext', px); rows[f.key].querySelector('output').textContent = px;
      });
    }
    var ready = opts.store.load().then(function (v) { published = clean(fields, v); draft = clone(published); paint(); });
    return {
      ready: ready, paintLook: paintLook,
      draft: function () { return clone(draft); }, published: function () { return clone(published); },
      pending: function () { return JSON.stringify(draft) !== JSON.stringify(published); },
      publish: function () { var sent = clone(draft); return Promise.resolve(opts.store.publish(clone(sent))).then(function () { published = sent; }); },
      discard: function () { draft = clone(published); paint(); },
    };
  }

  var api = { mount: mount, store: store, clean: clean, css: css };
  root.KitchenSpacing = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
