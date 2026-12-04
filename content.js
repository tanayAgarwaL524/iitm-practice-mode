(() => {
  'use strict';

  const owned = 'data-iitm-practice';
  const hidden = 'data-iitm-practice-hidden';
  const choiceList = '.submission-content .choices, app-assessment-question .choices';
  const expectedLabel = /^expected answers?\s*:?$/i;
  const expectedLine = /^expected answers?\s*:\s*(.+)$/i;
  const questionLabel = /^question\s*(\d+)\s*(?:\/|of)\s*(\d+)(?:\s*[•·]?\s*\d+(?:\.\d+)?\s*marks?)?$/i;
  const reviewLine = /^(?:(?:not attempted|attempted|correct|incorrect|partially correct|unanswered)(?:\s*(?=score)|$))?(?:score\s*:\s*\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?|no answer given\.?)?$/i;

  // Constructed stylesheets let this two-file extension style its local controls.
  const stylesheet = new CSSStyleSheet();
  stylesheet.replaceSync(`
    [${hidden}] { display: none !important; }
    [${owned}="options"] { display: grid; gap: 12px; }
    [${owned}="option"] {
      box-sizing: border-box; display: flex; align-items: center; gap: 12px;
      width: 100%; min-height: 46px; padding: 10px 14px;
      border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc;
      color: #172033; text-align: left; font: inherit; cursor: pointer;
    }
    [${owned}="option"]:hover { border-color: #8293ab; }
    [${owned}="option"][aria-pressed="true"] { background: #eaf2ff; border-color: #2563eb; }
    [${owned}="option"][data-result="correct"] { background: #e8f8ee; border-color: #168044; }
    [${owned}="option"][data-result="wrong"] { background: #fff0ef; border-color: #c6362e; }
    [${owned}="option"]:disabled { opacity: 1; cursor: default; }
    [${owned}="indicator"] {
      display: inline-grid; place-items: center; box-sizing: border-box; flex: 0 0 17px;
      height: 17px; border: 1px solid #8191a7; border-radius: 4px;
      background: #fff; color: #234db0; font-size: 12px; font-weight: bold;
    }
    [${owned}="options"][data-single] [${owned}="indicator"] { border-radius: 50%; }
    [${owned}="option-text"] { min-width: 0; overflow-wrap: anywhere; }
    [${owned}="option-text"] img { max-width: 100%; }
    [${owned}="entry"] { display: grid; gap: 8px; margin: 12px 0 16px; color: #172033; }
    [${owned}="entry"] input {
      box-sizing: border-box; width: min(100%, 380px); padding: 10px 12px;
      border: 1px solid #8293ab; border-radius: 8px; background: #fff; color: inherit; font: inherit;
    }
    [${owned}="entry"] output { color: #145932; overflow-wrap: anywhere; white-space: pre-wrap; }
    [${owned}="entry"] output[hidden] { display: none; }
    [${owned}="bar"] {
      position: fixed; z-index: 2147483647; bottom: max(16px, env(safe-area-inset-bottom));
      left: max(16px, env(safe-area-inset-left)); display: flex; align-items: center;
      gap: 10px; flex-wrap: wrap; max-width: calc(100vw - 32px); box-sizing: border-box;
      padding: 8px 10px; background: #fff; color: #172033; border: 1px solid #d4ddea;
      border-radius: 12px; box-shadow: 0 4px 20px #17203326; font: 14px/1.4 system-ui, sans-serif;
    }
    [${owned}="bar"] button {
      padding: 8px 12px; border: 0; border-radius: 7px; background: #1749bd; color: #fff;
      font: inherit; font-weight: 650; cursor: pointer;
    }
    [${owned}="bar"] [data-result] { padding: 4px 8px; border-radius: 6px; font-weight: 650; }
    [${owned}="bar"] [data-result="correct"] { background: #e8f8ee; color: #145932; }
    [${owned}="bar"] [data-result="wrong"] { background: #fff0ef; color: #9c211b; }
    [${owned}] button:focus-visible, [${owned}="option"]:focus-visible, [${owned}] input:focus-visible {
      outline: 2px solid #2563eb; outline-offset: 2px;
    }
  `);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, stylesheet];

  let current;
  let ui;
  let concealed = new Set();

  function clean(value) {
    return value.replace(/\s+/gu, ' ').trim();
  }

  function make(tag, part, label = '') {
    const element = document.createElement(tag);
    element.setAttribute(owned, part);
    element.textContent = label;
    return element;
  }

  function normalizeText(value) {
    return clean(value.normalize('NFC'));
  }

  function canonicalNumber(value) {
    const normalized = value.replace(/\u2212/g, '-');
    if (!/^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return null;
    const [mantissa, exponent = '0'] = normalized.replace(/,/g, '').split(/e/i);
    const [integer, fraction = ''] = mantissa.replace(/^[+-]/, '').split('.');
    const digits = (integer + fraction).replace(/^0+/, '');
    if (!digits) return '0';
    const significant = digits.replace(/0+$/, '');
    const power = BigInt(exponent) + BigInt(digits.length - significant.length - fraction.length);
    return `${mantissa.startsWith('-') ? '-' : ''}${significant}e${power}`;
  }

  function matchesAnswer(entered, expected) {
    const attempt = normalizeText(entered);
    const answer = normalizeText(expected);
    if (attempt === answer) return true;
    const number = canonicalNumber(attempt);
    return number !== null && number === canonicalNumber(answer);
  }

  // Read labels as DOM text so Angular's generated attribute names can change.
  function readLabels() {
    const labels = { questions: [], expected: [], review: [], yourAnswer: [] };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const visited = new Set();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const prefix = clean(node.data);
      if (!/^(?:question\b|expected\b|score\b|no answer\b|your answer\b|not attempted\b|attempted\b|correct\b|incorrect\b|partially correct\b|unanswered\b)/i.test(prefix)) continue;

      let element = node.parentElement;
      if (!element || element.closest(`[${owned}], script, style, template, [hidden], [aria-hidden="true"], .choice, .choice-text, .choices-legend, .backend-html`)) continue;

      for (let depth = 0; element && depth < 4; depth++, element = element.parentElement) {
        const value = clean(element.textContent);
        if (value.length > 600 || !value.toLowerCase().startsWith(prefix.toLowerCase())) break;
        if (visited.has(element)) continue;
        visited.add(element);

        const question = value.match(questionLabel);
        const expected = value.match(expectedLine);
        if (question) labels.questions.push({ element, number: `${question[1]}/${question[2]}` });
        if (expected || expectedLabel.test(value)) labels.expected.push({ element, value: expected?.[1] });
        if (reviewLine.test(value)) labels.review.push(element);
        if (/^your answer\s*:?$/i.test(value)) labels.yourAnswer.push(element);
      }
    }
    return labels;
  }

  function isExpected(card) {
    if (card.matches('.is-expected, .is-correct') ||
        [...card.querySelectorAll('.reveal-badge')].some(badge => /^(?:expected(?: answer)?|correct)$/i.test(clean(badge.textContent)))) {
      return true;
    }
    // The portal also uses a dashed amber border on some released answer cards.
    if (!card.matches('[disabled], [aria-disabled="true"]') && !card.closest('fieldset[disabled]')) return false;
    const style = getComputedStyle(card);
    const color = style.borderTopColor.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/);
    return style.borderTopStyle === 'dashed' && color &&
      Number(color[1]) >= 180 && Number(color[2]) >= 90 &&
      Number(color[1]) >= Number(color[2]) && Number(color[2]) > Number(color[3]) + 45;
  }

  function readOptions(scope) {
    for (const list of scope.querySelectorAll(choiceList)) {
      if (list.closest('[hidden], [aria-hidden="true"]')) continue;
      const cards = [...list.querySelectorAll('.choice')];
      const options = cards.map(card => ({
        card,
        letter: clean(card.querySelector('.choice-letter')?.textContent || ''),
        content: card.querySelector('.choice-text'),
        expected: Boolean(isExpected(card)),
      }));
      if (!options.some(option => option.expected) || !options.every(option => option.content)) continue;

      const single = cards.some(card => card.matches('[role="radio"]') || card.querySelector('.radio, input[type="radio"]')) ||
        !cards.some(card => card.matches('[role="checkbox"]') || card.querySelector('.checkbox, input[type="checkbox"]') || card.closest('.msq'));
      return { options, anchor: list, single };
    }
  }

  function findQuestion(labels) {
    for (const heading of labels.questions) {
      for (let scope = heading.element.parentElement; scope && scope !== document.documentElement; scope = scope.parentElement) {
        const choices = readOptions(scope);
        const answer = labels.expected.find(label => label.value && scope.contains(label.element));
        if (!choices && !answer) continue;

        const model = choices || { answer: answer.value, anchor: answer.element };
        const signature = choices
          ? choices.options.map(option => [option.letter, option.content.innerHTML, option.expected])
          : answer.value;
        return { ...model, scope, key: JSON.stringify([location.href, heading.number, choices?.single, signature]) };
      }
    }
  }

  function hideReview(model, labels) {
    const next = new Set();
    const add = element => {
      if (model.scope.contains(element) && !element.contains(model.anchor) && !element.contains(ui.container)) next.add(element);
    };
    if (model.options) next.add(model.anchor);
    for (const element of labels.review) add(element);
    for (const label of labels.expected) {
      if (label.element === model.anchor) next.add(label.element);
      else add(label.element);
    }

    // In text reviews, the portal shows the previous submission above the answer key.
    for (const label of labels.yourAnswer) {
      if (!model.scope.contains(label)) continue;
      const expected = labels.expected.find(item => item.element.parentElement === label.parentElement &&
        Boolean(label.compareDocumentPosition(item.element) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (!expected) continue;
      for (let element = label; element && element !== expected.element; element = element.nextElementSibling) add(element);
    }

    for (const element of concealed) {
      if (!next.has(element)) element.removeAttribute(hidden);
    }
    for (const element of next) {
      if (!element.hasAttribute(hidden)) element.setAttribute(hidden, '');
    }
    concealed = next;
  }

  function mount(model) {
    const bar = make('div', 'bar');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Assignment practice');
    const action = make('button', 'action', 'Check Answer');
    action.type = 'button';
    const status = make('span', 'status');
    status.setAttribute('role', 'status');
    bar.append(action, status);

    const container = make('div', model.options ? 'options' : 'entry');
    const selected = new Set();
    const buttons = [];
    let input;
    let output;
    let checked = false;

    if (model.options) {
      container.setAttribute('role', 'group');
      container.setAttribute('aria-label', 'Practice answer options');
      container.toggleAttribute('data-single', model.single);
      model.options.forEach((option, index) => {
        const button = make('button', 'option');
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        const indicator = make('span', 'indicator');
        indicator.setAttribute('aria-hidden', 'true');
        const content = option.content.cloneNode(true);
        content.setAttribute(owned, 'option-text');
        button.append(indicator, make('span', 'letter', option.letter), content);
        button.addEventListener('click', event => {
          event.preventDefault();
          event.stopPropagation();
          if (checked) return;
          if (!selected.delete(index)) {
            if (model.single) selected.clear();
            selected.add(index);
          }
          status.textContent = '';
          paintOptions();
        });
        buttons.push({ button, indicator });
        container.append(button);
      });
    } else {
      const label = make('label', 'label', 'Your practice answer');
      input = make('input', 'input');
      input.type = 'text';
      input.id = 'iitm-practice-answer';
      input.autocomplete = 'off';
      label.htmlFor = input.id;
      output = make('output', 'answer');
      output.hidden = true;
      input.addEventListener('input', () => { status.textContent = ''; });
      input.addEventListener('keydown', event => {
        event.stopPropagation();
        if (event.key === 'Enter' && !event.isComposing) {
          event.preventDefault();
          check();
        }
      });
      container.append(label, input, output);
    }

    function paintOptions() {
      buttons.forEach(({ button, indicator }, index) => {
        const chosen = selected.has(index);
        const correct = model.options[index].expected;
        button.setAttribute('aria-pressed', String(chosen));
        button.disabled = checked;
        button.removeAttribute('data-result');
        button.removeAttribute('aria-description');
        indicator.textContent = chosen ? '✓' : '';
        if (checked && (correct || chosen)) {
          button.dataset.result = correct ? 'correct' : 'wrong';
          button.setAttribute('aria-description', correct ? 'Correct option' : 'Incorrect selection');
          indicator.textContent = correct ? '✓' : '×';
        }
      });
    }

    function check() {
      if (checked) {
        checked = false;
        selected.clear();
        status.textContent = '';
        status.removeAttribute('data-result');
        action.textContent = 'Check Answer';
        if (input) {
          input.value = '';
          input.readOnly = false;
          output.hidden = true;
          output.textContent = '';
        }
        paintOptions();
        (input || buttons[0]?.button)?.focus();
        return;
      }

      checked = true;
      const correct = input ? matchesAnswer(input.value, model.answer) :
        model.options.every((option, index) => option.expected === selected.has(index));
      status.textContent = correct ? 'Correct!' : 'Incorrect';
      status.dataset.result = correct ? 'correct' : 'wrong';
      action.textContent = 'Hide & Retry';
      if (input) {
        input.readOnly = true;
        output.textContent = `Expected answer: ${model.answer}`;
        output.hidden = false;
      }
      paintOptions();
    }

    action.addEventListener('click', event => {
      event.stopPropagation();
      check();
    });
    return { container, bar };
  }

  function refresh() {
    if (!document.body) return;
    const labels = readLabels();
    const model = findQuestion(labels);
    if (!model || model.key !== current?.key || model.anchor !== current.anchor) {
      ui?.container.remove();
      ui?.bar.remove();
      current = model;
      ui = model && mount(model);
    }

    if (!model) {
      concealed.forEach(element => element.removeAttribute(hidden));
      concealed.clear();
      return;
    }

    if (!ui.container.isConnected) {
      // Place options outside the native fieldset, which can itself be disabled.
      const fieldset = model.options && model.anchor.closest('fieldset');
      if (fieldset) fieldset.after(ui.container);
      else model.anchor.before(ui.container);
    }
    if (!ui.bar.isConnected) document.body.append(ui.bar);
    hideReview(model, labels);
  }

  const observer = new MutationObserver(records => {
    if (records.some(record => {
      const element = record.target instanceof Element ? record.target : record.target.parentElement;
      if (element?.closest(`[${owned}]`)) return false;
      if (record.attributeName === 'style') return element.matches('.choice');
      if (record.type !== 'childList') return true;
      return [...record.addedNodes, ...record.removedNodes].some(node =>
        !(node instanceof Element && node.hasAttribute(owned)));
    })) refresh();
  });
  observer.observe(document, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'disabled', 'aria-disabled', 'hidden', 'aria-hidden', 'style'],
  });
  window.addEventListener('popstate', refresh);
  window.addEventListener('hashchange', refresh);
  refresh();
})();
