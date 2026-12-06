/* 搜索题目只打开预览，答案由读者自行展开。关闭后回到原页面和搜索结果。 */
(function () {
  'use strict';
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function addFigure(parent, svg, label) {
    if (!svg?.startsWith('<svg')) return;
    const img = element('img');
    // 作为图片展示内置 SVG，与页面 DOM 隔离。
    img.alt = label;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    parent.append(img);
  }
  function open(question, {description, topicName, topicHref, onClose}) {
    const dialog = element('dialog', null, 'atlas-question');
    dialog.setAttribute('aria-labelledby', 'atlas-question-title');
    const header = element('div', null, 'atlas-question-head');
    const close = element('button', '关闭');
    close.type = 'button';
    close.addEventListener('click', () => dialog.close());
    header.append(element('span', description), close);
    const heading = element('h2', question.prompt);
    heading.id = 'atlas-question-title';
    dialog.append(header, heading);
    addFigure(dialog, question.figure, '题目示意图');
    if (question.choices?.length) {
      const list = element('ul', null, 'atlas-question-choices');
      for (const choice of question.choices) {
        const li = element('li');
        li.append(element('b', choice.key), element('span', question.hideChoiceText && choice.figure ? '' : choice.text));
        addFigure(li, choice.figure, choice.text || '选项 ' + choice.key + ' 示意图');
        list.append(li);
      }
      dialog.append(list);
    }
    if (question.answer != null || question.explanation) {
      const details = element('details');
      details.append(element('summary', question.explanation ? '查看答案与解析' : '查看答案'));
      const choice = question.choices?.find(c => c.key === question.answer);
      if (question.answer != null) details.append(element('p', choice?.text ? choice.key + '．' + choice.text : question.answer, 'atlas-answer'));
      if (question.explanation) details.append(element('p', question.explanation));
      dialog.append(details);
    }
    let followingLink = false;
    if (topicHref) {
      const link = element('a', topicName || '查看知识点');
      link.href = topicHref;
      link.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        followingLink = true;
        dialog.close();
      });
      const footer = element('div', '知识点　', 'atlas-question-topic');
      footer.append(link);
      dialog.append(footer);
    }
    dialog.addEventListener('close', () => { dialog.remove(); onClose(followingLink); }, {once: true});
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) dialog.close();
    });
    document.body.append(dialog);
    window.SiyueQuestionMath?.render(dialog);
    dialog.showModal();
  }
  window.AtlasQuestionPreview = { open };
})();
