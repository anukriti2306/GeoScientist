import express from "express";
import bodyParser from "body-parser";
import cors from "cors";
import fetch from "node-fetch";

const app = express();
const PORT = 3001;

app.use(cors());
app.use(bodyParser.json());

// Set the Mistral model name
const MISTRAL_MODEL = "mistral"; 

// Helper function to process and stream the LLM response
async function streamOllamaResponse(ollamaResponse, res) {
    // Set headers for streaming response
    res.setHeader('Content-Type', 'text/plain');
    res.setHeader('Transfer-Encoding', 'chunked');

    let fullResponse = "";
    
    // The response is a stream of newline-separated JSON objects
    for await (const chunk of ollamaResponse.body) {
        try {
            const data = chunk.toString();
            // Process each line of the stream
            for (const line of data.split('\n').filter(l => l.trim() !== '')) {
                const json = JSON.parse(line);

                // For the final answer, we want to extract the text response
                const responseText = json.response;

                if (responseText) {
                    fullResponse += responseText;
                    // Write the text part directly to the client's stream
                    res.write(responseText);
                }

                // Check for 'done' field to break the stream
                if (json.done) {
                    // Send a special separator to signal the end of the text stream
                    // and include any final data (like tool calls or stats).
                    res.write("\n\n---OLLAMA-END-OF-STREAM---");
                    
                    // Now, send the final structured data as a JSON string
                    const finalStructuredData = {
                        action: json.action,
                        params: json.params,
                        finalAnswer: fullResponse, 
                    };
                    res.write(JSON.stringify(finalStructuredData));
                    return { fullResponse };
                }
            }
        } catch (e) {
            console.error("Error parsing Ollama stream chunk:", e);
        }
    }

    return { fullResponse };
}

app.post("/api/geospatial", async (req, res) => {
    try {
        const { query, mode } = req.body;
        if (!query) {
            return res.status(400).json({ error: "Query is required" });
        }

        if (mode === "cot-mode") {
            // --- Chain-of-Thought (CoT) Mode: Text Streaming (No Change) ---
            
            const cotPrompt = `You are a highly capable AI assistant specializing in detailed, step-by-step reasoning.
            
            **INSTRUCTIONS:**
            1. Analyze the user's query thoroughly.
            2. Provide a detailed, multi-step Chain-of-Thought (CoT) answer to the query.
            3. Structure your response using markdown headings and bullet points for clarity.
            4. Conclude with a concise final summary.
            
            User Query: ${query}
            
            Chain-of-Thought Answer:`;

            const ollamaCoTResponse = await fetch("http://localhost:11434/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    model: MISTRAL_MODEL,
                    prompt: cotPrompt,
                    stream: true, 
                    options: { temperature: 0.7 },
                }),
            });

            if (!ollamaCoTResponse.ok) {
                const errorText = await ollamaCoTResponse.text();
                return res
                    .status(500)
                    .json({ error: "Ollama CoT request failed", details: errorText });
            }

            await streamOllamaResponse(ollamaCoTResponse, res);
            res.end(); 
            
        } else {
            // --- Geospatial (geo-mode) / Fallback logic: Dual Call (Planning + Execution) ---
            
            const combinedPrompt = `You are a helpful AI assistant that specializes in geospatial data analysis. Your role is to convert natural language queries into a single structured JSON object.
            
            **INSTRUCTIONS:**
            1. Analyze the user's query.
            2. Determine the appropriate 'action'. Supported action is: "find_locations". If no geospatial action is clear, use "unsupported".
            3. Generate a concise, direct text 'answer' for the user's query.
            4. The final output MUST be a valid JSON object with **two root keys**: 'action' and 'answer', and an optional 'params' key.
            5. Do not include any other text or explanation outside of the JSON.
            
            **OUTPUT FORMATS:**
            - To find a location: {"action": "find_locations", "params": {"query": "all parks"}, "answer": "I will find all parks and highlight them on the map."}
            - For a general question: {"action": "unsupported", "params": {"query": "what is the capital of france"}, "answer": "The capital of France is Paris."}
            
            User Query: ${query}
            
            JSON Output:`;

            const ollamaGeoResponse = await fetch("http://localhost:11434/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    model: MISTRAL_MODEL,
                    prompt: combinedPrompt,
                    stream: false, 
                    format: "json",
                    options: { temperature: 0.2 },
                }),
            });

            if (!ollamaGeoResponse.ok) {
                const errorText = await ollamaGeoResponse.text();
                return res
                    .status(500)
                    .json({ error: "Ollama geospatial request failed", details: errorText });
            }

            const geoData = await ollamaGeoResponse.json();

            let parsedResponse = null;
            let rawJsonString = geoData.response; 

            try {
                // 1. Aggressive cleaning of the raw string to remove non-JSON text
                rawJsonString = rawJsonString
                    .replace(/^```json\s*/, '')      // Remove opening ```json
                    .replace(/\s*```$/, '')          // Remove closing ```
                    .replace(/[\u0000-\u001f\u007f-\u009f]/g, "") // 💥 NEW: Remove all non-printable ASCII chars
                    .trim();

                // 2. Locate the full JSON object within the cleaned string
                const jsonMatch = rawJsonString.match(/\{[\s\S]*\}/);
                
                if (jsonMatch) {
                    const jsonString = jsonMatch[0];
                    parsedResponse = JSON.parse(jsonString);
                } else {
                    throw new Error("JSON object not found in LLM response.");
                }
                
            } catch (e) {
                console.error("Failed to parse LLM's JSON response. This often happens on the first query.", e);
                console.error("Original (cleaned) content that failed to parse:", rawJsonString);
                
                // 💥 KEY CHANGE: Guaranteed friendly fallback message
                parsedResponse = { 
                    action: "unsupported", 
                    answer: "The LLM's initial response format was unclear. The map action may have still executed. Try your query again!" 
                };
            }

            const action = parsedResponse.action;
            const params = parsedResponse.params;
            // 💥 Fix: Ensure finalAnswer is set from the parsed response, even if the map fails later
            let finalAnswer = parsedResponse.answer || "I couldn't generate a response for that query."; 
            let geojson = null;

            // 2. Geospatial Execution (Nominatim) - Only proceed if action is valid
            if (action === "find_locations" && params && params.query) {
                const locationQuery = params.query;
                const nominatimUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(locationQuery)}&format=geojson&polygon_geojson=1&limit=1`;
                
                try {
                    const nominatimResponse = await fetch(nominatimUrl, {
                        headers: { 'User-Agent': 'Chat2Geo/1.0 (contact@example.com)' }
                    });
                    
                    if (nominatimResponse.ok) {
                        geojson = await nominatimResponse.json();
                        
                        if (geojson.features.length === 0) {
                            finalAnswer = `I couldn't find any geospatial data for "${locationQuery}". Please try another location.`;
                            geojson = null;
                        } else if (parsedResponse.action === 'find_locations') {
                            // If parsing worked and we found data, use the LLM's planned answer
                            finalAnswer = parsedResponse.answer;
                        }
                    } else {
                        console.error("Nominatim API error:", nominatimResponse.statusText);
                        finalAnswer = "Sorry, I had trouble connecting to the geospatial data service.";
                    }
                } catch (apiError) {
                    console.error("API call failed:", apiError);
                    finalAnswer = "Sorry, an unexpected error occurred while fetching geospatial data.";
                }
            } 

            // Send the combined answer and geojson back in a single JSON response
            res.json({ finalAnswer, geojson });
        }
    } catch (err) {
        console.error("Error in /api/geospatial:", err);
        if (!res.headersSent) {
            res
                .status(500)
                .json({ error: "Something went wrong", details: err.message });
        } else {
            res.end();
        }
    }
});

app.listen(PORT, () => {
    console.log(`✅ Server running on http://localhost:${PORT}`);
});