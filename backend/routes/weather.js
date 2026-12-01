// routes/weather.js
// -----------------------------------------------------------------------------
// Uses Open-Meteo (https://open-meteo.com), a free weather API that requires
// no API key/signup, so the project runs out of the box. Results are cached
// in SQLite for CACHE_MINUTES so the dashboard doesn't hammer the API on
// every poll, and the last good reading is served if a fetch ever fails
// (e.g. no internet access).
// -----------------------------------------------------------------------------
const express = require("express");
const router = express.Router();
const db = require("../db/database");

const CACHE_MINUTES = 15;

// Open-Meteo "weather code" -> human description (subset covering common cases)
const WEATHER_CODES = {
  0: "Clear Sky",
  1: "Mostly Clear",
  2: "Partly Cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Fog",
  51: "Light Drizzle",
  53: "Drizzle",
  55: "Heavy Drizzle",
  61: "Light Rain",
  63: "Rain",
  65: "Heavy Rain",
  71: "Light Snow",
  73: "Snow",
  75: "Heavy Snow",
  80: "Rain Showers",
  81: "Rain Showers",
  82: "Violent Showers",
  95: "Thunderstorm",
  96: "Thunderstorm",
  99: "Thunderstorm",
};

function getSetting(key, fallback) {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? row.value : fallback;
}

async function fetchLiveWeather(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,weather_code`;
  const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);
  const data = await res.json();
  const code = data.current?.weather_code;
  return {
    temp_c: data.current?.temperature_2m ?? null,
    description: WEATHER_CODES[code] || "Unknown",
  };
}

router.get("/", async (req, res) => {
  const lat = getSetting("latitude", "17.6868");
  const lon = getSetting("longitude", "83.2185");
  const city = getSetting("city", "Visakhapatnam");
  const country = getSetting("country_code", "IN");
  const location = `${city}, ${country}`;

  const cached = db.prepare("SELECT * FROM weather_cache WHERE id = 1").get();
  const cacheAgeMs = cached ? Date.now() - new Date(cached.fetched_at).getTime() : Infinity;
  const isFresh = cacheAgeMs < CACHE_MINUTES * 60 * 1000;

  if (cached && isFresh) {
    return res.json({
      temp: cached.temp_c,
      description: cached.description,
      location: cached.location,
      source: "cache",
      fetchedAt: cached.fetched_at,
    });
  }

  try {
    const live = await fetchLiveWeather(lat, lon);
    const fetched_at = new Date().toISOString();
    db.prepare(
      `INSERT INTO weather_cache (id, temp_c, description, location, fetched_at)
       VALUES (1, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET temp_c = excluded.temp_c,
         description = excluded.description, location = excluded.location,
         fetched_at = excluded.fetched_at`
    ).run(live.temp_c, live.description, location, fetched_at);

    res.json({
      temp: live.temp_c,
      description: live.description,
      location,
      source: "live",
      fetchedAt: fetched_at,
    });
  } catch (err) {
    if (cached) {
      // Stale cache beats no data at all.
      return res.json({
        temp: cached.temp_c,
        description: cached.description,
        location: cached.location,
        source: "stale-cache",
        fetchedAt: cached.fetched_at,
        error: "weather refresh failed",
      });
    }
    res.status(502).json({ error: "weather unavailable" });
  }
});

module.exports = router;
