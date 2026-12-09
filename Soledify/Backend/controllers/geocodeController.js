const pool = require("../config/db");

const memoryCache = new Map();
let lastNominatimCallAt = 0;
let geocodeQueue = Promise.resolve();

function formatCoordKey(lat, lon) {
    return `${Number(lat).toFixed(4)},${Number(lon).toFixed(4)}`;
}

function formatReadableAddress(payload) {
    if (!payload) return null;
    const addr = payload.address || {};
    const primary =
        payload.name ||
        addr.amenity ||
        addr.building ||
        addr.industrial ||
        addr.commercial ||
        addr.residential ||
        addr.house_number ||
        addr.road ||
        addr.neighbourhood ||
        addr.suburb ||
        addr.village ||
        addr.town;
    const road = addr.road && addr.road !== primary ? addr.road : null;
    const locality =
        addr.suburb ||
        addr.neighbourhood ||
        addr.city_district ||
        addr.town ||
        addr.village;
    const city =
        addr.city ||
        addr.town ||
        addr.state_district ||
        addr.county;

    const parts = [];
    for (const part of [primary, road, locality, city]) {
        if (part && !parts.includes(part)) {
            parts.push(part);
        }
    }

    if (parts.length > 0) {
        return parts.slice(0, 4).join(", ").slice(0, 500);
    }

    if (typeof payload.display_name === "string" && payload.display_name.trim()) {
        return payload.display_name
            .split(",")
            .map(s => s.trim())
            .filter(Boolean)
            .slice(0, 3)
            .join(", ")
            .slice(0, 500);
    }

    return null;
}

async function fetchNominatim(lat, lon) {
    const now = Date.now();
    const waitMs = Math.max(0, 1100 - (now - lastNominatimCallAt));
    if (waitMs > 0) {
        await new Promise(resolve => setTimeout(resolve, waitMs));
    }
    lastNominatimCallAt = Date.now();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);

    try {
        const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=18&addressdetails=1`;
        const res = await fetch(url, {
            headers: {
                "User-Agent": "Soledify-FieldOps/1.0 (site-visit-management)",
                "Accept-Language": "en"
            },
            signal: controller.signal
        });

        if (!res.ok) {
            throw new Error(`Nominatim HTTP ${res.status}`);
        }

        const data = await res.json();
        return formatReadableAddress(data);
    } finally {
        clearTimeout(timer);
    }
}

async function reverseGeocodeCoords(lat, lon) {
    const numLat = Number(lat);
    const numLon = Number(lon);
    if (!Number.isFinite(numLat) || numLat < -90 || numLat > 90 ||
        !Number.isFinite(numLon) || numLon < -180 || numLon > 180) {
        throw new Error("Invalid coordinates");
    }

    const coordKey = formatCoordKey(numLat, numLon);
    if (memoryCache.has(coordKey)) {
        return {
            location_name: memoryCache.get(coordKey),
            provider: "nominatim",
            cached: true
        };
    }

    const [cachedRows] = await pool.execute(
        "SELECT location_name, provider FROM geocode_cache WHERE coord_key = ? LIMIT 1",
        [coordKey]
    );
    if (cachedRows.length > 0 && cachedRows[0].location_name) {
        memoryCache.set(coordKey, cachedRows[0].location_name);
        return {
            location_name: cachedRows[0].location_name,
            provider: cachedRows[0].provider,
            cached: true
        };
    }

    // Serialize outbound Nominatim requests to respect 1 req/s rate limit
    const task = geocodeQueue.then(() => fetchNominatim(numLat, numLon));
    geocodeQueue = task.catch(() => {});

    try {
        const locationName = await task;
        if (locationName) {
            memoryCache.set(coordKey, locationName);
            await pool.execute(
                `INSERT INTO geocode_cache (coord_key, latitude, longitude, location_name, provider)
                 VALUES (?, ?, ?, ?, 'nominatim')
                 ON DUPLICATE KEY UPDATE location_name = VALUES(location_name)`,
                [coordKey, numLat, numLon, locationName]
            );
            return {
                location_name: locationName,
                provider: "nominatim",
                cached: false
            };
        }
        return {
            location_name: null,
            provider: "nominatim",
            cached: false,
            fallback: `${numLat.toFixed(5)}, ${numLon.toFixed(5)}`
        };
    } catch (error) {
        console.warn("Reverse geocoding fallback:", error.message);
        return {
            location_name: null,
            provider: "nominatim",
            cached: false,
            fallback: `${numLat.toFixed(5)}, ${numLon.toFixed(5)}`,
            warning: "Reverse geocoding service unavailable; coordinates retained"
        };
    }
}

async function reverseGeocodeHandler(req, res) {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);

    if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
        !Number.isFinite(lon) || lon < -180 || lon > 180) {
        return res.status(400).json({
            success: false,
            message: "Valid lat (-90..90) and lon (-180..180) query parameters are required"
        });
    }

    try {
        const result = await reverseGeocodeCoords(lat, lon);
        return res.json({
            success: true,
            latitude: lat,
            longitude: lon,
            ...result
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Unable to reverse geocode coordinates"
        });
    }
}

module.exports = {
    reverseGeocodeCoords,
    reverseGeocodeHandler
};
