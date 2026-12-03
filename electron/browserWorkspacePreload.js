// Untrusted websites receive no JARVIS bridge. Install these capture-phase
// guards immediately rather than waiting for the document-ready event, so site scripts
// cannot submit a form before the listeners exist. Mutation requests are also
// denied in Electron's main process, including top-level POST navigation.
function blockFormSubmission(event) {
  event.preventDefault();
  event.stopImmediatePropagation();
}

document.addEventListener("submit", blockFormSubmission, true);
document.addEventListener("click", (event) => {
  const submitter = event.target?.closest?.('button[type="submit"], input[type="submit"], input[type="image"]');
  if (submitter) blockFormSubmission(event);
}, true);
