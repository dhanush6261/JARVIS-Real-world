// Untrusted websites receive no JARVIS bridge. This isolated preload only
// blocks HTML form submission paths; mutation network requests are separately
// denied in the Electron main process.
window.addEventListener("DOMContentLoaded", () => {
  document.addEventListener("submit", (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  document.addEventListener("click", (event) => {
    const submitter = event.target?.closest?.('button[type="submit"], input[type="submit"], input[type="image"]');
    if (submitter) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
});
