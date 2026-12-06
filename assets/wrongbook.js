/* 错题本：诊断时答错 / 不会的题按孩子收进本机，供错题本页查看、重做、打印。
 * 只读写 localStorage，不上传、不需要账号。题目内容存快照，错题本页不必加载题库。window.SiyueWrong。 */
(function () {
  'use strict';
  var KEY = 'cnmWrong.v1';
  var MAX_PER_BUCKET = 300;
  var GUEST = 'guest';
  var MAX_TEXT = 4000;
  var SUBJECT_NAME = {
    math: '数学', chinese: '语文', science: '科学',
    morality: '道德与法治', history: '历史', geography: '地理', biology: '生物', chemistry: '化学', english: '英语', physics: '物理'
  };

  function read(k, fallback) {
    try {
      var v = JSON.parse((window.SiyueStorage || localStorage).getItem(k));
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function write(k, v) {
    try { (window.SiyueStorage || localStorage).setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  }

  function store() {
    var s = read(KEY, null);
    if (!s || typeof s !== 'object' || Array.isArray(s)) return {};
    return s;
  }
  function bucketKey(childId) { return childId ? String(childId) : GUEST; }
  function bucketOf(s, childId) {
    var b = s[bucketKey(childId)];
    return Array.isArray(b) ? b.filter(function (e) { return e && typeof e === 'object' && e.qid; }) : [];
  }
  function text(v) { return v == null ? '' : String(v).slice(0, MAX_TEXT); }
  function cleanChoices(list) {
    if (!Array.isArray(list) || !list.length) return null;
    var out = [];
    list.forEach(function (c) {
      if (c && c.key != null) {
        var option = { key: text(c.key), text: text(c.text) };
        if (c.figure) option.figure = c.figure;
        out.push(option);
      }
    });
    return out.length ? out : null;
  }

  /* entry.childId 决定写入哪个孩子的桶（没有则 guest），不会存进条目。
   * 同一孩子同一 qid 再次答错时，保存此次作答和题面，累加次数。每桶最多 300 条，超了丢最旧的。 */
  function record(entry) {
    if (!entry || !entry.qid) return false;
    var s = store();
    var key = bucketKey(entry.childId);
    var rows = bucketOf(s, key);
    var qid = String(entry.qid);
    var kind = entry.kind === 'skip' ? 'skip' : 'wrong';
    var ts = Number(entry.ts) > 0 ? Number(entry.ts) : Date.now();
    var hit = rows.find(function (row) { return row.qid === qid; });
    if (hit) {
      hit.count = (Number(hit.count) > 0 ? Number(hit.count) : 1) + 1;
    } else {
      hit = { qid: qid, topicId: '', topic: '', subject: 'math', prompt: '', choices: null,
        answer: '', explanation: '', count: 1 };
      rows.push(hit);
    }
    hit.chosen = text(entry.chosen);
    hit.kind = kind;
    hit.ts = ts;
    ['topicId', 'topic', 'prompt', 'answer', 'explanation'].forEach(function (field) {
      if (entry[field] != null) hit[field] = text(entry[field]);
    });
    if (entry.subject) hit.subject = text(entry.subject);
    if ('choices' in entry) hit.choices = cleanChoices(entry.choices);
    if ('figure' in entry) hit.figure = entry.figure || undefined;
    if ('hideChoiceText' in entry) hit.hideChoiceText = entry.hideChoiceText || undefined;
    rows.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
    if (rows.length > MAX_PER_BUCKET) rows = rows.slice(rows.length - MAX_PER_BUCKET);
    s[key] = rows;
    return write(KEY, s);
  }

  /* 最近答错的在前。 */
  function list(childId) {
    return bucketOf(store(), childId).sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
  }
  function count(childId) { return bucketOf(store(), childId).length; }

  function remove(childId, qid) {
    var s = store();
    var key = bucketKey(childId);
    var rows = bucketOf(s, key);
    var left = rows.filter(function (e) { return e.qid !== String(qid); });
    if (left.length === rows.length) return false;
    s[key] = left;
    return write(KEY, s);
  }

  function clear(childId) {
    var s = store();
    var key = bucketKey(childId);
    if (!(key in s)) return true;
    delete s[key];
    return write(KEY, s);
  }

  window.SiyueWrong = {
    KEY: KEY,
    GUEST: GUEST,
    MAX_PER_BUCKET: MAX_PER_BUCKET,
    SUBJECT_NAME: SUBJECT_NAME,
    record: record,
    list: list,
    count: count,
    remove: remove,
    clear: clear
  };
})();
