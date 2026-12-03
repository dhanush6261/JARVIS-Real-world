(function attachVoiceCommands(global) {
  function greetingForHour(hour) {
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    if (hour < 21) return "Good evening";
    return "Good night";
  }

  function parseVoiceCommand(transcript) {
    const text = String(transcript || "").trim();
    const normalized = text.toLowerCase();
    if (/(?:hey )?jarvis (?:wake up|wake)/.test(normalized)) return { type: "wake" };
    if (/(?:hey )?jarvis go to sleep/.test(normalized)) return { type: "sleep" };
    const youtubeMatch = normalized.match(/(?:open youtube(?: and)?(?: play)?|play)\s+(.+)/);
    if (youtubeMatch) return { type: "youtube-search", query: text.slice(text.length - youtubeMatch[1].length).trim() };
    if (/open youtube/.test(normalized)) return { type: "youtube-search", query: "" };
    return { type: "unknown", transcript: text };
  }

  global.VoiceCommands = { greetingForHour, parseVoiceCommand };
})(typeof window === "undefined" ? globalThis : window);
