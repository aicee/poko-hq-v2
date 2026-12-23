// Each surface owns its DOM. Never set theme attributes on the Helper document.
function watchTheme(apply) {
  let changed = false;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes.theme) return;
    changed = true;
    apply(changes.theme.newValue === 'daybook');
  });
  chrome.storage.local.get(['theme','officeFolded']).then(({theme,officeFolded}) => {
    if (!changed) apply(theme === 'daybook',officeFolded === true);
  }, () => {
    if (!changed) apply(false);
  });
}
