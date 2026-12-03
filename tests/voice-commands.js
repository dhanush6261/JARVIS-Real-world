const assert = require("node:assert/strict");
require("../frontend/js/voiceCommands.js");

assert.equal(VoiceCommands.greetingForHour(8), "Good morning");
assert.equal(VoiceCommands.greetingForHour(14), "Good afternoon");
assert.equal(VoiceCommands.greetingForHour(19), "Good evening");
assert.equal(VoiceCommands.greetingForHour(23), "Good night");
assert.deepEqual(VoiceCommands.parseVoiceCommand("Hey Jarvis wake up"), { type: "wake" });
assert.deepEqual(VoiceCommands.parseVoiceCommand("Hey Jarvis go to sleep"), { type: "sleep" });
assert.deepEqual(VoiceCommands.parseVoiceCommand("Open YouTube and play the Pushpa movie of Butta Bomma"), {
  type: "youtube-search", query: "the Pushpa movie of Butta Bomma",
});
console.log("Voice command checks passed.");
