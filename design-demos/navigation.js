(() => {
  const home = document.getElementById('page-home');
  if (!home) return;
  const directory = new URL(home.href);
  const menu = document.getElementById('atlas-menu');
  if (!menu) return;
  const sample = Boolean(document.body.hasAttribute('data-example-report'));
  menu.querySelector('.atlas-page-name').textContent = sample ? '示例报告' : '学情诊断';
  for (const link of menu.querySelectorAll('[data-subject]')) {
    const target = new URL(directory);
    target.searchParams.set('subject', link.dataset.subject);
    link.href = target.href;
  }
  const start = menu.querySelector('.page-links a');
  if (start) {
    start.href = directory.href;
    menu.addEventListener('toggle', () => { start.href = directory.href; });
  }
})();
