'use strict';
const root = document.querySelector('main');
const mathOptions = {
  delimiters: [
    {left: '$$', right: '$$', display: true},
    {left: '\\[', right: '\\]', display: true},
    {left: '\\(', right: '\\)', display: false},
    {left: '$', right: '$', display: false},
  ],
  // Repeated underscores in a formula represent a learner's answer blank.
  preProcess: tex => tex.replace(/_{2,}/g, '\\underline{\\phantom{000}}'),
  trust: false, maxExpand: 500, maxSize: 12, strict: 'ignore',
  throwOnError: false, errorColor: 'inherit',
};

let activeGen = 0;
let lastWidth = 0;
let lastReportedHeight = 0;

function fit() {
  if (!root.clientWidth) return;
  lastWidth = root.clientWidth;
  for (const expr of root.querySelectorAll('.katex')) {
    expr.style.zoom = 1;
    const width = Math.max(0,
      ...Array.from(expr.querySelectorAll('.base'), node => node.offsetWidth),
      expr.closest('.katex-display') ? expr.scrollWidth : 0);
    if (width > root.clientWidth) expr.style.zoom = (root.clientWidth - 2) / width;
  }
}

function reportHeight(force) {
  if (!activeGen) return 0;
  const h = Math.ceil(Math.max(root.getBoundingClientRect().height, root.scrollHeight));
  if (h > 0 && (force || h !== lastReportedHeight)) {
    lastReportedHeight = h;
    document.title = activeGen + ':' + h;
  }
  return h;
}

function fitAndReport(force) {
  fit();
  return reportHeight(force);
}

window.renderFormula = function(text, fontSizePx, colorHex, generation) {
  activeGen = generation;
  lastWidth = 0;
  lastReportedHeight = 0;
  root.style.fontSize = fontSizePx + 'px';
  root.style.color = '#' + colorHex;
  root.textContent = text;
  renderMathInElement(root, mathOptions);
  fitAndReport(true);
};

window.clearFormula = function() {
  activeGen = 0;
  lastWidth = 0;
  lastReportedHeight = 0;
  root.textContent = '';
};

document.fonts.ready.then(() => {
  if (activeGen) fitAndReport(true);
});

window.addEventListener('resize', () => {
  if (activeGen && root.clientWidth !== lastWidth) fitAndReport(false);
});
