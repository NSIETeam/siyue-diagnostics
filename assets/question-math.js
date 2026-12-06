/* Format question text at display time. Stored answers and identifiers retain their source spelling. */
(function (win) {
  'use strict';

  const delimited = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\$])\$(?!\$)((?:\\.|[^$\n])+?)(?<!\\)\$(?!\$)/g;
  const entities = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:'\u00a0', pi:'π',
    radic:'√', times:'×', divide:'÷', minus:'−', le:'≤', ge:'≥', ne:'≠', middot:'·', deg:'°', sup2:'²', sup3:'³'};
  const possible = /[$\\^]|&#?(?:\w+);/;
  const excluded = 'math,svg,code,pre,kbd,script,style,textarea,input,select,[contenteditable=true],[data-no-math],.question-formula';
  const bareCommand = /\\(?:[dt]?frac|sqrt|sin|cos|tan|log|ln|pi|theta|alpha|beta|gamma|pm|mp|times|div|cdot|leq?|geq?|neq|infty|angle|perp|parallel)\b/g;
  function decode(s) {
    return s.replace(/&(\w+|#\d{1,7}|#x[\da-f]{1,6});/gi,(raw,key) => {
      if (Object.hasOwn(entities,key)) return entities[key];
      if (!key.startsWith('#')) return raw;
      const n = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2),16) : Number(key.slice(1));
      return n >= 32 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : raw;
    });
  }
  function formula(tex, block) {
    const span = document.createElement('span');
    span.className = 'question-formula';
    try {
      // Native MathML works on screen and in PDFs without a separate font download.
      const normalized = tex.replace(/\\uline\b/g, '\\underline');
      const expression = !block && /\\(?:d?frac)\b/.test(normalized) ? '\\displaystyle ' + normalized : normalized;
      win.katex.render(expression,span,{output:'mathml',displayMode:block,trust:false,throwOnError:true,
        strict:'ignore',maxExpand:500,maxSize:20});
      span.querySelectorAll('annotation').forEach(n=>n.remove());
    } catch {
      // Preserve an unsupported expression verbatim so the reader can consult the source.
      span.textContent = tex;
      span.title = '题源中的公式原文';
    }
    return span;
  }
  function groupEnd(s, at) {
    if (s[at] !== '{') return at;
    let depth = 1;
    for (let i = at + 1; i < s.length; i++) {
      if (s[i] === '\\') { i++; continue; }
      if (s[i] === '{') depth++;
      if (s[i] === '}' && --depth === 0) return i + 1;
    }
    return at;
  }
  function powers(out, text) {
    // Plain-text question banks also use x^2 and x^(m²-m), with no TeX delimiters.
    const pattern = /(?<=[\p{L}\d)\]])\^(?:\(([-+−\w²³.*/ ]{1,48})\)|\{([-+−\w²³.*/ ]{1,48})\}|([-+−]?\d+(?:\.\d+)?))/gu;
    let offset = 0;
    for (const m of text.matchAll(pattern)) {
      out.append(text.slice(offset,m.index));
      const sup = document.createElement('sup');
      sup.textContent = m[1] || m[2] || m[3]; out.append(sup);
      offset = m.index+m[0].length;
    }
    out.append(text.slice(offset));
  }
  function plain(out, text) {
    // Imported competition papers encode the answer line as ~\uline{~~~~~~~~}~.
    text = text.replace(/~*\\(?:uline|underline)\s*\{(?:[~ \t]|\\q?quad|\\,)+\}~*/g,'_____');
    // Handle common commands recorded without delimiters, keeping surrounding prose as text.
    let offset = 0;
    const re = new RegExp(bareCommand);
    for (let m; (m = re.exec(text));) {
      const arity = m[0].endsWith('frac') ? 2 : m[0] === '\\sqrt' ? 1 : 0;
      let end = re.lastIndex, complete = true;
      if (m[0] === '\\sqrt') end += (text.slice(end).match(/^\s*\[\d+\]/) || [''])[0].length;
      for (let i = 0; i < arity; i++) {
        const at = end + (text.slice(end).match(/^\s*/) || [''])[0].length;
        end = groupEnd(text,at);
        if (end === at) { complete = false; break; }
      }
      if (!complete) continue;
      powers(out,text.slice(offset,m.index));
      out.append(formula(text.slice(m.index,end),false));
      offset = end; re.lastIndex = end;
    }
    powers(out,text.slice(offset));
  }
  function replace(node) {
    const value = decode(node.data);
    const out = document.createDocumentFragment();
    let offset = 0;
    for (const m of value.matchAll(delimited)) {
      // Two monetary amounts in prose aren't a pair of math delimiters.
      if (m[4] && /^\s*\d[\d.,]*\s+[^=^_{}\\]*$/.test(m[4]) && /^\d/.test(value.slice(m.index+m[0].length))) continue;
      plain(out,value.slice(offset,m.index));
      const tex = (m[1] ?? m[2] ?? m[3] ?? m[4]).trim();
      const ownLine = !(value.slice(0,m.index).split('\n').pop().trim() || value.slice(m.index+m[0].length).split('\n')[0].trim());
      out.append(formula(tex,Boolean((m[1] || m[2]) && ownLine)));
      offset = m.index + m[0].length;
    }
    plain(out,value.slice(offset));
    node.replaceWith(out);
  }
  function render(container) {
    if (!container || !win.katex) return;
    const walker = document.createTreeWalker(container,NodeFilter.SHOW_TEXT);
    const marked = [];
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (possible.test(n.data) && !n.parentElement?.closest(excluded)) marked.push(n);
    }
    marked.forEach(replace);
  }
  win.SiyueQuestionMath = {render};
})(window);
