import express from "express";
import bodyParser from "body-parser";
import cors from "cors";
import fetch from "node-fetch"; // Using node-fetch
import pg from "pg";
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "gemma:2b";
const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434/api/generate";

// --- PostGIS Database Connection ---
const { Pool } = pg;
const pool = new Pool({
  user: process.env.DB_USER || "postgres",
  host: process.env.DB_HOST || "localhost",
  database: process.env.DB_NAME || "vw_db",
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT ? parseInt(process.env.DB_PORT) : 5432,
});

pool.query("SELECT postgis_version();")
  .then(res => console.log(`✅ PostGIS connection successful: ${res.rows[0].postgis_version}`))
  .catch(err => { console.error("❌ PostGIS connection error:", err.message); if (err.message.includes('password authentication failed')) { console.error("   Please check your .env file and ensure DB_PASSWORD is correct."); } });
// ---------------------------------

app.use(cors());
app.use(bodyParser.json());

// --- Utility Functions ---
function parseModelJSON(text) {
  if (!text) return null;
  try {
    const cleaned = text.replace(/^```json/i, "").replace(/```$/, "").trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || lastBrace < firstBrace) return null;
    const potentialJson = cleaned.substring(firstBrace, lastBrace + 1);
    return JSON.parse(potentialJson);
  } catch (err) {
    console.error("❌ Failed to parse model JSON:", err.message);
    return null;
  }
}

async function fetchNominatimGeoJSON(query) {
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=geojson&polygon_geojson=1&limit=1`;
    const response = await fetch(url, { headers: { "User-Agent": "GeoAssistant/1.0 (dev@example.com)" }, });
    if (!response.ok) { console.warn(`❌ Nominatim request failed with status: ${response.status}`); return null; }
    return await response.json();
  } catch (err) {
    console.warn("❌ Nominatim fetch failed:", err.message);
    return null;
  }
}

// 🔁 Stream response for Chain-of-Thought mode (Modified to send structured data at the end)
async function streamOllamaResponse(ollamaResponse, res, dbData) { // Added dbData parameter
    res.setHeader("Content-Type", "text/plain");
    res.setHeader("Transfer-Encoding", "chunked");

    let full = ""; // Accumulates the text response
    let lineBuffer = "";
    const stream = ollamaResponse.body;

    if (!stream) {
        console.error("❌ Ollama stream body is null.");
        if (!res.writableEnded) {
            res.write("\n\n---OLLAMA-STREAM-ERROR---");
            res.write(JSON.stringify({ error: "Stream body missing" }));
            res.end();
        }
        return;
    }

    stream.setEncoding('utf8');

    // Internal function to send the final combined data
    const sendFinalData = () => {
        const finalResponse = {
            finalAnswer: full || dbData.summary, // Use CoT text, fallback to DB summary
            // Include pre-fetched database results
            geojson: dbData.geojson,
            geoData: dbData.geoData,
            tasks: dbData.tasks,
            charts: dbData.charts,
        };
        if (!res.writableEnded) {
            res.write("\n\n---OLLAMA-END-OF-STREAM---"); // Marker
            res.write(JSON.stringify(finalResponse)); // Send combined JSON
            console.log("Stream finished, sending combined final data.");
            res.end(); // End the response
        }
    };

    stream.on('data', (chunk) => {
        lineBuffer += chunk;
        const lines = lineBuffer.split("\n");
        lineBuffer = lines.pop() || "";

        for (const currentLine of lines) {
            if (!currentLine.trim()) continue;
            try {
                const json = JSON.parse(currentLine);
                if (json.response) {
                    full += json.response;
                    if (!res.writableEnded) res.write(json.response);
                }
                // When 'done' is received, call sendFinalData
                if (json.done) {
                    console.log("Stream finished ('done: true' received).");
                    sendFinalData();
                    stream.destroy(); // Cleanup stream
                    return; // Exit handler
                }
            } catch (parseErr) {
                console.error("Stream parse error (inner):", parseErr.message, "Line:", currentLine);
            }
        }
    });

    stream.on('end', () => {
        console.log("Stream ended ('end' event).");
        // Process buffer if stream ends without 'done: true'
        if (lineBuffer) {
           try {
               const json = JSON.parse(lineBuffer);
               if (json.response) { full += json.response; if (!res.writableEnded) res.write(json.response); }
           } catch (finalParseErr) { console.error("Stream parse error (final line on end):", finalParseErr.message, "Line:", lineBuffer); }
        }
        // Send final data even if 'done:true' wasn't in the last chunk
        if (!res.writableEnded) {
            sendFinalData();
        }
    });

    stream.on('error', (streamErr) => {
         console.error("❌ Ollama stream error event:", streamErr.message, streamErr);
         if (!res.writableEnded) {
              res.write("\n\n---OLLAMA-STREAM-ERROR---");
              res.write(JSON.stringify({ error: "Stream error occurred", details: streamErr.message }));
              res.end();
         }
    });
}


// ================================
// 🧠 POST /api/geospatial
// ================================
app.post("/api/geospatial", async (req, res) => {
  const { query, mode } = req.body;
  if (!query) return res.status(400).json({ error: "Query is required." });

  // --- Common Logic: Parse Entity and Guess Type (Used by both modes) ---
  console.log(`\n--- Processing query: "${query}" (Mode: ${mode}) ---`);
  let entity = '';
  // Match entity *after* trigger phrases
  const triggerPhrases = [ 'population of', 'gdp of', 'map of', 'show me', 'what is the population of', 'what is the gdp of', 'where is', 'capital of', 'cities in', 'district of', 'state of', 'province of', 'continent of', 'analyze', 'analysis for' ].join('|');
  const entityMatch = query.match(new RegExp(`(?:${triggerPhrases})\\s+([\\p{L}\\p{N}\\s'.\\-\\(\)]+?)(?:[?.!]|$)`, 'ui'));
  if (entityMatch && entityMatch[1]) {
      entity = entityMatch[1].trim().replace(/^(the|an?|in|of)\b\s*/i, '').replace(/[?.!,;:]$/, '').trim();
  } else {
      // Fallback: If no trigger phrase, assume the *last part* might be the entity
      console.warn("Could not find trigger phrase, attempting fallback entity parsing.");
      entity = query.replace(/^.*\b(of|in|is|the|for|give me|find)\b\s*/i, '').trim().replace(/[?.!]$/, '').trim();
  }
  // Final cleanup
  entity = entity.replace(/[^\p{L}\p{N}\s'.-]/gu, ' ').replace(/\s+/g, ' ').trim();
  
  let queryType = 'unknown'; // Initialize queryType
  // Sanity check entity before guessing type
  if (!entity || entity.length < 2 || /\b(me|data|analysis|population|gdp|map)\b/i.test(entity)) {
      console.warn(`Entity parsing resulted in potentially invalid entity: '${entity}'. Reverting for Nominatim.`);
      entity = query.replace(/[^\p{L}\p{N}\s'-.]/gu, ' ').replace(/\s+/g, ' ').trim(); // Basic clean for Nominatim
      if (!entity) {
           console.error("Could not parse a meaningful entity from the query.");
           return res.status(400).json({ error: "Could not understand the location in the query." });
      }
      // Don't guess type if parsing failed
  } else {
      // Guess type only if entity seems valid
      if (/\b(district)\b/i.test(query)) { queryType = 'district'; console.log("Keyword 'district' found."); }
      else if (/\b(city|cities|town|capital)\b/i.test(query)) { queryType = 'city'; console.log("Keyword 'city/town/capital' found."); }
      else if (/\b(state|province|region|county)\b/i.test(query)) { queryType = 'state'; console.log("Keyword 'state/province/region' found."); }
      else if (/\b(continent)\b/i.test(query)) { queryType = 'continent'; console.log("Keyword 'continent' found."); }
      else { // Check known names
           if (/\b(Bengaluru Urban|Mumbai Suburban|Chennai|Hyderabad|Pune|Ahmedabad|Kolkata|Jaipur|Surat|Lucknow|Kanpur|Nagpur|Indore|Thane|Bhopal|Visakhapatnam|Patna|Vadodara|Ghaziabad|Ludhiana|Agra|Nashik|Faridabad|Meerut|Rajkot|Varanasi|Srinagar|Aurangabad|Dhanbad|Amritsar|Allahabad|Ranchi|Howrah|Coimbatore|Jabalpur|Gwalior|Vijayawada|Jodhpur|Madurai|Raipur|Kota|Guwahati|Chandigarh|Solapur|Hubli–Dharwad|Bareilly|Mysore|Tiruchirappalli|Gurgaon|Aligarh|Jalandhar|Bhubaneswar|Salem|Warangal|Guntur|Noida|Kochi|Siliguri)\b/i.test(entity)) queryType = 'district';
           else if (/\b(Bengaluru|Paris|Tokyo|London|Delhi|Mumbai|New York|Los Angeles|Chicago)\b/i.test(entity)) queryType = 'city';
           else if (/\b(Karnataka|California|Bavaria|Ontario|Maharashtra|Texas|Florida|Illinois|Quebec|Andaman and Nicobar|Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chandigarh|Chhattisgarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Kerala|Ladakh|Lakshadweep|Madhya Pradesh|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Puducherry|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal)\b/i.test(entity)) queryType = 'state';
           else { queryType = 'country'; console.log("Defaulting type to 'country'."); }
      }
  }
  console.log(`Parsed entity: '${entity}', Type guess: ${queryType}`);
  // --- End Parsing ---


  try {
    // --- Pre-fetch DB Data for BOTH Modes ---
    const dbResults = {
      geoData: [], geojson: null, charts: { populationDistribution: [], gdpDistribution: [] }, tasks: [], summary: ""
    };
    let mainGeom = null;
    let primaryQueryResult = null;
    let foundName = entity || query;

    if (entity && queryType !== 'unknown') {
        let primaryQuery = ''; let queryParams = [entity]; let taskDescription = `Query database for '${entity}' (${queryType})`;
        try {
            switch (queryType) {
                case 'district': primaryQuery = `SELECT gid, name_2 as name, name_1 as state_name, type_2 as type, engtype_2 as eng_type, ST_AsGeoJSON(geom) as geojson, geom FROM gadm_india_districts WHERE name_2 ILIKE '%' || $1 || '%' OR varname_2 ILIKE '%' || $1 || '%' LIMIT 1`; break;
                case 'city': primaryQuery = `SELECT name, adm0name as country, pop_max as population, ST_AsGeoJSON(geom) as geojson, geom FROM cities WHERE name ILIKE $1 ORDER BY population DESC NULLS LAST LIMIT 1`; break;
                case 'state': const indianStatesRegex = /\b(Andaman and Nicobar|Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chandigarh|Chhattisgarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Ladakh|Lakshadweep|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Puducherry|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal)\b/i; if (indianStatesRegex.test(entity)) { primaryQuery = `SELECT gid, name_1 as name, type_1 as type, engtype_1 as eng_type, ST_AsGeoJSON(geom) as geojson, geom FROM gadm_india_states WHERE name_1 ILIKE $1 LIMIT 1`; taskDescription = `Query gadm_india_states table for '${entity}'`; } else { primaryQuery = `SELECT gid, name, name_en, adm0_a3 as country_code, postal, region, ST_AsGeoJSON(geom) as geojson, geom FROM admin1 WHERE name ILIKE $1 OR name_en ILIKE $1 OR postal ILIKE $1 LIMIT 1`; taskDescription = `Query admin1 table for '${entity}'`; } break;
                case 'continent': primaryQuery = `SELECT continent as name, ST_AsGeoJSON(geom) as geojson, geom FROM continents WHERE continent ILIKE $1 LIMIT 1`; break;
                case 'country': default: primaryQuery = `SELECT gid, name, continent, economy, income_grp, pop_est as population, gdp_md as gdp, gdp_year, ST_AsGeoJSON(geom) as geojson, geom FROM countries WHERE name ILIKE $1 OR admin ILIKE $1 OR sovereignt ILIKE $1 LIMIT 1`; taskDescription = `Query countries table for '${entity}'`; queryType = 'country'; break;
            }
            console.log(`Executing query for type ${queryType}:\n${primaryQuery}\nParams: [${queryParams.join(', ')}]`);
            const { rows } = await pool.query(primaryQuery, queryParams);
            console.log(`Primary query returned ${rows.length} rows.`);
            if (rows.length > 0) {
                primaryQueryResult = rows[0]; mainGeom = primaryQueryResult.geom; dbResults.geojson = primaryQueryResult.geojson ? JSON.parse(primaryQueryResult.geojson) : null; foundName = primaryQueryResult.name || primaryQueryResult.name_1 || primaryQueryResult.name_2 || primaryQueryResult.continent || entity; console.log(`Found 1 record in ${queryType} table: ${foundName}`);
                console.log("Populating geoData attributes..."); let attrId = 1; for (const key in primaryQueryResult) { if (key === 'geom' || key === 'geojson' || key === 'gid' || primaryQueryResult[key] === null || primaryQueryResult[key] === undefined) continue; let type = 'metadata'; let value = primaryQueryResult[key]; let name = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()).replace(/ Name 1/,' State').replace(/ Name 2/, ' District').replace(/^Gid$/, 'ID'); if (['name', 'name_1', 'name_2', 'country', 'continent', 'region', 'adm0name', 'state_name', 'name_en'].includes(key)) type = 'location'; else if (key === 'population') { type = 'demographic'; value = Number(value).toLocaleString(); name = "Est. Population"; } else if (key === 'gdp') { type = 'economy'; value = `$${Number(value).toLocaleString()} Million`; name = `Est. GDP (${primaryQueryResult.gdp_year || 'Year ?'})`; } else if (key === 'economy') type = 'economy'; else if (key === 'income_grp') { type = 'economy'; name = "Income Group"; } else if (key.match(/_a3|_code|postal$/i)) { type = 'location'; name = name.toUpperCase(); } else if (key.includes('type')) { name = name.replace('Eng ', '').replace(/^Type$/, 'Type Desc'); } if (key.endsWith('_year') || key.startsWith('gid_')) continue; dbResults.geoData.push({ id: attrId++, name: name, value: value.toString(), type: type, confidence: 1.0 }); } console.log("Finished populating geoData:", dbResults.geoData);
                dbResults.summary = `Successfully retrieved data for ${foundName}.`; dbResults.tasks.push({ id: 1, description: taskDescription, status: "completed", result: `Found 1 match: ${foundName}` });
            } else { console.log(`No records found in ${queryType} table for: ${entity}`); dbResults.summary = `Could not find data for '${entity}' (${queryType}) in the database.`; dbResults.tasks.push({ id: 1, description: taskDescription, status: "completed", result: `No records found.` }); }
        } catch (dbErr) { console.error(`❌ PostGIS ${queryType} query error:`, dbErr.message); dbResults.summary = `An error occurred while querying the ${queryType} table for '${entity}'.`; dbResults.tasks.push({ id: 1, description: taskDescription || `Query database for ${entity}`, status: "failed", result: dbErr.message }); }
        // --- Secondary Query for Charts ---
        if (mainGeom) { console.log("Proceeding to secondary chart query..."); let chartQuery = ''; let chartTaskDesc = ''; let chartPopColumn = ''; let chartGdpColumn = ''; let chartNameColumn = ''; let includeSelf = true; if (queryType === 'country') { chartQuery = `SELECT c.gid, c."name", c."pop_est", c."gdp_md" FROM countries c WHERE ST_Intersects(c.geom, $1) AND c.gid != $2 ORDER BY c."pop_est" DESC NULLS LAST LIMIT 5;`; chartTaskDesc = `Query neighboring countries`; chartPopColumn = 'pop_est'; chartGdpColumn = 'gdp_md'; chartNameColumn = 'name'; console.log("Chart type: Neighboring Countries"); } else if (queryType === 'state' || queryType === 'district' || queryType === 'continent') { chartQuery = `SELECT name, pop_max FROM cities WHERE ST_Within(geom, $1) ORDER BY pop_max DESC NULLS LAST LIMIT 5;`; chartTaskDesc = `Query top cities within ${foundName}`; chartPopColumn = 'pop_max'; chartGdpColumn = ''; chartNameColumn = 'name'; includeSelf = false; console.log("Chart type: Cities Within"); } if (chartQuery) { try { const chartQueryParams = queryType === 'country' ? [mainGeom, primaryQueryResult?.gid] : [mainGeom]; console.log("Executing chart query:\n", chartQuery, "\nParams:", chartQueryParams.map(p => typeof p === 'object' ? '[geom]' : p)); const { rows: chartRows } = await pool.query(chartQuery, chartQueryParams); console.log(`Found ${chartRows.length} records for chart query.`); if (chartRows.length > 0 || includeSelf) { console.log("Populating chart data..."); const mainEntityPop = primaryQueryResult?.[chartPopColumn || 'population'] ? Number(primaryQueryResult[chartPopColumn || 'population']) : 0; const mainEntityGdp = primaryQueryResult?.[chartGdpColumn || 'gdp'] ? Number(primaryQueryResult[chartGdpColumn || 'gdp']) : 0; const mainEntityName = foundName; dbResults.charts.populationDistribution = [ ...(includeSelf ? [{ name: mainEntityName, value: mainEntityPop }] : []), ...chartRows.map(row => ({ name: row[chartNameColumn], value: row[chartPopColumn] ? Number(row[chartPopColumn]) : 0 })) ].filter(item => item.value > 0).sort((a, b) => b.value - a.value); console.log("Population chart data:", dbResults.charts.populationDistribution); if (chartGdpColumn) { console.log("Populating GDP chart data..."); dbResults.charts.gdpDistribution = [ ...(includeSelf ? [{ name: mainEntityName, value: mainEntityGdp }] : []), ...chartRows.map(row => ({ name: row[chartNameColumn], value: row[chartGdpColumn] ? Number(row[chartGdpColumn]) : 0 })) ].filter(item => item.value > 0).sort((a, b) => b.value - a.value); console.log("GDP chart data:", dbResults.charts.gdpDistribution); } else { console.log("Skipping GDP chart population (no GDP column specified)."); } } else { console.log("No chart rows found and not including self, chart data empty."); } dbResults.tasks.push({ id: 'chart_query', description: chartTaskDesc, status: "completed", result: `Found ${chartRows.length} related records.` }); } catch (chartErr) { console.error(`❌ PostGIS chart query error (${queryType}):`, chartErr.message); dbResults.tasks.push({ id: 'chart_query', description: chartTaskDesc, status: "failed", result: chartErr.message }); } } else { console.log("No applicable chart query for this query type:", queryType); } }
        // --- Nominatim Fallback for GeoJSON ---
        if (!dbResults.geojson && entity) { console.log("Attempting Nominatim fallback for geojson..."); const nominatimGeo = await fetchNominatimGeoJSON(entity); if (nominatimGeo) { dbResults.geojson = nominatimGeo; if (!primaryQueryResult) { dbResults.summary = `Could not find '${entity}' in database. Found a map boundary using Nominatim.`; } else { dbResults.summary += ` Map boundary found using Nominatim.`; } dbResults.tasks.push({ id: 2, description: `Fallback to Nominatim for '${entity}'`, status: "completed", result: `Found geojson boundary.` }); } else { dbResults.tasks.push({ id: 2, description: `Fallback to Nominatim for '${entity}'`, status: "failed", result: `No boundary found.` }); if (!primaryQueryResult) { dbResults.summary = `Could not find data or a map boundary for '${entity}'.`; } } }
    } else { // No valid entity parsed or unknown type
        dbResults.summary = "Could not parse a location from the query or determine its type.";
        dbResults.tasks.push({ id: 1, description: `Parse query`, status: "failed", result: `Could not identify location/type in "${query}"` });
        if(entity) { console.log(`Attempting Nominatim fallback after parsing failure, using entity: '${entity}'...`); const nominatimGeo = await fetchNominatimGeoJSON(entity); if (nominatimGeo) { dbResults.geojson = nominatimGeo; dbResults.summary = `Could not parse query effectively. Found map boundary for '${entity}' using Nominatim.`; dbResults.tasks.push({ id: 2, description: `Fallback to Nominatim for '${entity}'`, status: "completed", result: `Found geojson boundary.` }); } else { dbResults.tasks.push({ id: 2, description: `Fallback to Nominatim for '${entity}'`, status: "failed", result: `No boundary found.` }); } }
    }
    // --- End DB Data Fetching ---


    // 🔹 Now, handle based on mode
    if (mode === "cot-mode") {
      // Construct CoT prompt (using original user query)
      const cotPrompt = `
You are a concise geospatial reasoning assistant.
Explain your thinking **step-by-step** using **clear markdown formatting**. Use:
- Headings (e.g., '# Step 1: ...')
- Bullet points ('- ') for details within steps.
- Bold ('**text**') for key terms.

Keep your explanation **brief (2-4 steps maximum)** and **focused** on directly answering the user's query.
**Do not** include conversational filler.

Query: ${query}
Answer:
`;
      // Initiate Ollama streaming call
      const streamRes = await fetch(OLLAMA_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
              model: OLLAMA_MODEL,
              prompt: cotPrompt,
              stream: true,
              options: { temperature: 0.4 },
          }),
      });

      if (!streamRes.ok || !streamRes.body) {
          const errText = await streamRes.text();
          console.error("❌ Ollama streaming error:", errText);
          // Send back the DB results found so far, but with an error summary
          dbResults.summary = `Error communicating with Ollama for analysis: ${errText}`;
          dbResults.tasks.push({id: 'cot_fetch', description: 'Fetch CoT analysis', status: 'failed', result: errText});
           return res.status(500).json({
                finalAnswer: dbResults.summary, // Send error summary
                geojson: dbResults.geojson,
                geoData: dbResults.geoData,
                tasks: dbResults.tasks,
                charts: dbResults.charts,
           });
      }
      // Pass the stream response AND the pre-fetched DB data to the handler
      await streamOllamaResponse(streamRes, res, dbResults);
      return; // streamOllamaResponse handles ending the response

    } else { // Geo Mode
        // ✅ Send the final data (already prepared in dbResults)
        console.log("--- Sending final response to client (Geo Mode) ---", { summary: dbResults.summary, geoData: dbResults.geoData, tasks: dbResults.tasks, charts: dbResults.charts, /* geojson excluded */ });
        res.json({
          finalAnswer: dbResults.summary,
          geojson: dbResults.geojson,
          geoData: dbResults.geoData,
          tasks: dbResults.tasks,
          charts: dbResults.charts,
        });
        return; // End geo-mode
    }

  } catch (err) { // Outer catch block
    console.error("❌ Server error:", err.message);
    if (!res.headersSent) { res.status(500).json({ error: "Internal server error", details: err.message }); }
  }
});

// ✅ Start server
app.listen(PORT, () => {
  console.log(`🚀 Geo AI Server running on port ${PORT}`);
});

