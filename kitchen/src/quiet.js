/* kitchen · the quiet layout (optional): KitchenSteps.mount({ layout: 'quiet' })
   The same four steps with much less on screen at once: each step is a closed toggle, opening one closes the others, and
   the sections inside are closed toggles too. A foot stays in view with Compare, Discard, Revert and Publish.
   It only moves the panel's own elements inside the panel's own container, so every control keeps its code and its
   checks. A section this file doesn't know yet becomes a closed toggle under its own title.
   arrange(container, { steps, show(id), revert?, canRevert?(), discard() }) → { open(id | null), refresh(pending) } */
(function (root) {
  'use strict';
  function make(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function button(cls, label) { var b = make('button', cls); b.type = 'button'; b.textContent = label; return b; }
  var SMALL = /^(a|an|and|of|or|the|to)$/;
  function title(h) {   // a heading's own words in title case, without its "i" tip or buttons
    var c = h.cloneNode(true); c.querySelectorAll('button').forEach(function (b) { b.remove(); });
    return c.textContent.trim().split(/\s+/).map(function (w, i) { return i && SMALL.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
  }
  function toggle(label, cls) { var d = make('details', 'mise-q__tog' + (cls ? ' ' + cls : ''), '<summary></summary><div class="mise-q__body"></div>'); d.firstChild.textContent = label; return d; }

  /* each h3 and what follows it → a closed toggle.
     known: [[selector inside, title]] in the order wanted; stay: what keeps its place above the toggles (messages) */
  function group(box, known, stay) {
    if (!box) return;
    var groups = [], cur = null;
    Array.prototype.slice.call(box.children).forEach(function (n) {
      if (n.tagName === 'H3') {
        cur = toggle(title(n)); groups.push(cur); box.insertBefore(cur, n);
        n.querySelectorAll('button:not(.mise-tipi)').forEach(function (b) { cur.lastChild.appendChild(b); });
        var tip = n.querySelector('.mise-tipi [role="tooltip"]'); if (tip) cur.firstChild.title = tip.textContent;
        n.hidden = true; cur.lastChild.appendChild(n);
      } else if (cur) { if (stay && n.matches(stay)) box.insertBefore(n, groups[0]); else cur.lastChild.appendChild(n); }
    });
    (known || []).slice().reverse().forEach(function (k) {
      groups.forEach(function (g) {
        if (!g.querySelector(k[0])) return;
        g.firstChild.textContent = k[1]; box.insertBefore(g, box.querySelector(':scope > .mise-q__tog'));
      });
    });
  }
  /* toggles over parts of a box that the panel redraws: the parts stay where they are, a class shows them */
  function sections(wrap, list) {
    var btns = {};
    function show(id, on) { btns[id].setAttribute('aria-expanded', String(on)); wrap.classList.toggle('show-' + id, on); }
    list.forEach(function (x) {
      var b = button('mise-q__btn', x[1]); if (x[2]) b.title = x[2]; b.setAttribute('data-sec', x[0]); b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', function () { show(x[0], b.getAttribute('aria-expanded') !== 'true'); });
      btns[x[0]] = b; wrap.appendChild(b);
    });
    return function () { list.forEach(function (x) { show(x[0], true); }); };
  }

  /* every role: the main ones in view; status and chart, tag and calculated colours each behind a toggle, and a colour's
     gradient folded under that colour. The Frosting panel redraws these rows, so they are dressed again each time. */
  function colours(sw) {
    if (!sw) return function () {};
    var core = {}, open = {}, wrap = sw.parentNode; wrap.classList.add('mise-q__colours');
    root.FrostingTokens.roles.forEach(function (r) { if (r.group === 'core' && r.name.indexOf('progress') !== 0) core[r.name] = 1; });
    var all = sections(wrap, [['other', 'Status and Chart Colours'], ['tag', 'Tag Colours'], ['calc', 'Calculated Colours']]);
    function dress() {
      sw.querySelectorAll('.fr-sw').forEach(function (row) {
        if (row.hasAttribute('data-grp')) return;
        var k = row.querySelector('[data-k]').getAttribute('data-k');
        row.setAttribute('data-grp', row.querySelector('.fr-sw__calc') ? 'calc' : core[k] ? 'main' : k.indexOf('tag-') === 0 ? 'tag' : 'other');
        if (!row.querySelector('[data-gtoggle]')) return;
        var on = row.classList.contains('has-fill'), b = button('mise-q__btn mise-q__grad', on ? 'Gradient' : '');
        b.title = 'Gradient'; b.setAttribute('aria-label', 'Gradient for ' + k + (on ? ', on' : ''));
        function set(v) { open[k] = v; b.setAttribute('aria-expanded', String(v)); row.classList.toggle('is-open', v); }
        set(!!open[k]); b.addEventListener('click', function (e) { e.stopPropagation(); set(!open[k]); });
        row.insertBefore(b, row.querySelector('.fr-sw__tools'));
      });
    }
    new MutationObserver(dress).observe(sw, { childList: true }); dress();
    return all;
  }

  /* Fine-tune's parts as toggles of their own. The Fontdant panel redraws the insides of [data-dials] and [data-styles],
     so those two stay whole. */
  var SAY = {   // the type checks in plainer words; one this doesn't know is shown as the panel says it
    'Tracking sign': ['Letters set close together on small text (under 20px)', /^(\S+) -(\S+?)em @ (\S+)px$/, function (m) { return m[1] + ': −' + m[2] + ' em at ' + m[3] + 'px'; }],
    'Leading bands': ['Line spacing outside the usual range', /^(\S+) leading (\S+) outside (\S+)$/, function (m) { return m[1] + ': ' + m[2] + ' (usually ' + m[3] + ')'; }],
  };
  function sizes(fine) {
    var dials = fine && fine.querySelector('[data-dials]'), styles = fine && fine.querySelector('[data-styles]'); if (!dials || !styles) return;
    var wrap = make('div', 'mise-q__type'), one = toggle('One Style', 'mise-q__one'), notes = toggle('Readability Notes', 'mise-q__notes');
    var all = sections(wrap, [['scale', 'Whole Scale', 'The size of every text step, from smallest to largest'], ['weights', 'Font Weights', 'How thick the letters are for each kind of text']]);
    fine.parentNode.insertBefore(wrap, fine); wrap.appendChild(dials); one.lastChild.appendChild(styles); wrap.appendChild(one); wrap.appendChild(notes);
    fine.open = false; fine.hidden = true;
    fine.addEventListener('toggle', function () { if (fine.open) { fine.open = false; one.open = true; all(); } });   // opened by a Fix link
    function draw() {
      var body = notes.lastChild, list = styles.querySelectorAll('.fd-styles__checks li'); body.textContent = ''; notes.hidden = !list.length;
      list.forEach(function (li) {
        var t = li.textContent, i = t.indexOf(': '), name = i < 0 ? t : t.slice(0, i), say = SAY[name], h = make('p', 'mise-q__noteh'), ul = make('ul');
        h.textContent = say ? say[0] : name; body.appendChild(h);
        if (i >= 0) t.slice(i + 2).split('; ').forEach(function (x) { var m = say && x.match(say[1]), row = make('li'); row.textContent = m ? say[2](m) : x; ul.appendChild(row); });
        if (ul.children.length) body.appendChild(ul);
      });
    }
    new MutationObserver(draw).observe(styles, { childList: true }); draw();
  }

  function arrange(box, o) {
    var $ = function (s) { return box.querySelector(s); }, heads = {}, bodies = {}, shell = $('.mise-shell');
    var fd = $('.fd-pal'), ctl = $('.fd-pal__controls'), space = $('[data-spacesec]');
    group($('.fr-pal'), [['[data-grid]', 'Presets'], ['[data-favs]', 'My Palettes'], ['[data-swatches]', 'My Colours'], ['[data-pins]', 'Build Around a Colour']], '[data-flash], [data-badge], [data-extras]');
    var extras = $('.fr-pal [data-extras]'); if (extras) { group(extras); extras.parentNode.appendChild(extras); }   // an app's own section goes last
    var allColours = colours($('[data-swatches]'));
    group(fd, [['[data-cards]', 'Presets'], ['[data-pick]', 'Fonts']], '.fd-pal__grid, [data-addbox]');
    [$('.fd-pal__grid'), $('[data-addbox]')].forEach(function (e) { if (fd && e) fd.appendChild(e); });   // after the toggles
    group(ctl, [['[data-scaling]', 'Size and Styles']], '[data-flash], [data-notes]');
    sizes($('[data-fine]'));
    if (space) { group(space); if (ctl) ctl.appendChild(space); }
    group($('.mise-expo'), [], '[data-handoffslot]');
    var hand = $('[data-handoffslot]'); if (hand) hand.parentNode.appendChild(hand);

    /* the steps as toggles */
    function open(id) {
      Object.keys(heads).forEach(function (k) { heads[k].setAttribute('aria-expanded', String(k === id)); bodies[k].toggleAttribute('data-on', k === id); });
      if (id && heads[id].getBoundingClientRect().top < 0) heads[id].scrollIntoView({ block: 'start' });
    }
    o.steps.forEach(function (st, i) {
      var body = $('[data-body="' + st.id + '"]'), h = button('mise-q__step', ''); h.title = st.tip; h.id = 'mise-q-' + st.id;
      h.innerHTML = '<span class="mise-q__n">' + (i + 1) + '</span><span></span>'; h.lastChild.textContent = st.label;
      h.setAttribute('data-step-head', st.id); h.setAttribute('aria-expanded', 'false'); h.setAttribute('aria-controls', body.id);
      h.addEventListener('click', function () { if (h.getAttribute('aria-expanded') === 'true') open(null); else o.show(st.id); });
      body.setAttribute('role', 'region'); body.setAttribute('aria-labelledby', h.id); body.classList.add('mise-q__stepbody');
      body.parentNode.insertBefore(h, body); heads[st.id] = h; bodies[st.id] = body;
    });
    box.addEventListener('click', function (e) {   // a Fix / Adjust link is about to point at a control: open what it is in
      if (!e.target.closest('[data-body="spec"], [data-body="expo"]') || e.target.closest('[data-step-go]')) return;
      setTimeout(function () {
        if (bodies.frosting.hasAttribute('data-on')) { $('[data-swatches]').closest('details').open = true; allColours(); }
        if (bodies.fontdant.hasAttribute('data-on')) $('[data-scaling]').closest('details').open = true;
      }, 0);
    });

    /* the foot */
    var foot = make('div', 'mise-q__foot'), row = make('div', 'mise-q__acts'), tools = $('.mise-steps__tools'), status = $('[data-peekstatus]'), sheet = $('[data-pubsheet]');
    var peek = $('[data-peekbtn]'), pub = $('[data-toppub]'), discard = button('', 'Discard'), revert = o.revert ? button('', 'Revert') : null;
    if (peek) { peek.textContent = 'Compare'; row.appendChild(peek); }
    discard.setAttribute('data-discard', ''); discard.title = 'Throw away changes you haven\'t published'; discard.addEventListener('click', o.discard); row.appendChild(discard);
    if (revert) { revert.setAttribute('data-revert', ''); revert.title = 'Go back to the look before your last Publish'; revert.addEventListener('click', o.revert); row.appendChild(revert); }
    if (pub) row.appendChild(pub);
    if (tools) foot.appendChild(tools);     // what's left in it: the upgrade notice, when there is one
    if (status) foot.appendChild(status);
    foot.appendChild(row); if (sheet) foot.appendChild(sheet);
    foot.appendChild(make('p', 'mise-q__flash')); foot.lastChild.setAttribute('role', 'status');
    shell.appendChild(foot); shell.classList.add('mise-q');
    function refresh(pending) { discard.disabled = !pending; if (revert) revert.disabled = !!(o.canRevert && !o.canRevert()); }
    refresh(false);
    return { open: open, refresh: refresh, say: function (msg) { foot.querySelector('.mise-q__flash').textContent = msg || ''; } };
  }

  var api = { arrange: arrange };
  root.KitchenQuiet = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
