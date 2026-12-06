(function () {
  'use strict';
  var back = document.getElementById('page-back');
  if (!back) return;

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !back.contains(event.target)) return;
    // 直接打开或从站外进入时，链接本身指向上级页面。
    var canGoBack = window.navigation ? window.navigation.canGoBack :
      history.length > 1 && (history.state?.graphJump || (document.referrer && new URL(document.referrer).origin === location.origin));
    event.preventDefault();
    if (canGoBack) history.back();
    else if (location.href !== back.href) location.replace(back.href);
  });
})();
