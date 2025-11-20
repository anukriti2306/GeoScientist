"use client";
import { useState, useCallback } from "react"; // Removed useRef as it wasn't used here
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable";
// **FIX**: Corrected import paths to use relative paths again
import ChatInterface from "../components/ChatInterface";
import MapView from "../components/MapView";
import DataPanel from "../components/DataPanel";
import { Card } from "@/components/ui/card";
import { Globe, MessageSquare, BarChart3, Map } from "lucide-react";
// Removed AnimatePresence as we'll use conditional rendering/hiding

// --- Data Interfaces ---
interface GeoJSON { type: string; [key: string]: any; }
interface Task { id: number | string; description: string; status: "pending" | "completed" | "failed"; result?: string; }
interface GeoData { id: number | string; name: string; value: string; type: string; confidence: number; }
interface ChartData { populationDistribution?: { name: string; value: number }[]; gdpDistribution?: { name: string; value: number }[]; trends?: { year: string; [key: string]: any }[]; }
interface ServerResponseData { finalAnswer: string; geojson: GeoJSON | null; geoData: GeoData[]; tasks: Task[]; charts: ChartData; }
interface Message { role: "user" | "assistant"; content: string; isError?: boolean; }

export default function Index() {
  // --- State ---
  const [messages, setMessages] = useState<Message[]>([]);
  const [geojson, setGeojson] = useState<GeoJSON | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [dashboardData, setDashboardData] = useState<{ geoData: GeoData[], charts: ChartData }>({ geoData: [], charts: {} });
  const [loading, setLoading] = useState(false);
  const [showMap, setShowMap] = useState(true);

  // --- Callbacks ---
  const handleQuerySubmit = useCallback(async (query: string, mode: "geo-mode" | "cot-mode"): Promise<void> => {
    setLoading(true);
    setMessages(prev => [...prev, { role: "user", content: query }]);
    const isStreaming = mode === "cot-mode";

    if (!isStreaming) {
        setGeojson(null);
        setTasks([]);
        setDashboardData({ geoData: [], charts: {} });
    }

    try {
      const response = await fetch("http://localhost:3001/api/geospatial", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, mode }), });
      if (!response.ok) { throw new Error(`Server error: ${response.status} ${response.statusText}`); }

      setMessages(prev => [...prev, { role: "assistant", content: "" }]);

      if (isStreaming) {
        const reader = response.body?.getReader(); if (!reader) throw new Error("Failed to get stream reader.");
        const decoder = new TextDecoder(); let buffer = ""; let done = false; let finalStreamData: any = null;
        const updateMessage = (newContent: string) => { setMessages(prev => { const updated = [...prev]; const last = updated[updated.length - 1]; if (last && last.role === "assistant") last.content = newContent; return updated; }); };
        while (!done) { const { value, done: doneReading } = await reader.read(); done = doneReading; if (value) { buffer += decoder.decode(value, { stream: true }); const separator = "\n\n---OLLAMA-END-OF-STREAM---"; const parts = buffer.split(separator); if (parts.length > 1) { const textPart = parts[0]; const jsonPart = parts[1]; updateMessage(textPart); try { finalStreamData = JSON.parse(jsonPart); } catch (e) { console.warn("handleQuerySubmit: Could not parse final JSON part of stream:", e); } done = true; } else { updateMessage(buffer); } } }
        setGeojson(null); setTasks([]); setDashboardData({ geoData: [], charts: {} });

      } else { // Geo Mode (JSON)
        const data: ServerResponseData = await response.json();
        const fullResponseText = data.finalAnswer || "Analysis complete.";
        setMessages(prev => { const updated = [...prev]; const last = updated[updated.length - 1]; if (last && last.role === "assistant") last.content = fullResponseText; return updated; });
        setGeojson(data.geojson || null);
        setTasks(data.tasks || []);
        setDashboardData({ geoData: data.geoData || [], charts: data.charts || {} });
      }
    } catch (error: any) {
      console.error("❌ Fetch error in handleQuerySubmit:", error);
      const errorMsg = `⚠️ Sorry, something went wrong. ${error.message || 'Please check the server connection and try again.'}`;
      setMessages(prev => { const last = prev[prev.length - 1]; if (last && last.role === "assistant" && last.content === "") { const updated = [...prev]; updated[updated.length - 1] = { role: "assistant", content: errorMsg, isError: true }; return updated; } return [...prev, { role: "assistant", content: errorMsg, isError: true }]; });
      setGeojson(null); setTasks([]); setDashboardData({ geoData: [], charts: {} });
    } finally {
      setLoading(false);
    }
  }, []); // Empty dependency array

  // Wrapped handleRegionSelect in useCallback
  const handleRegionSelect = useCallback((geojsonFeature: any): void => {
    setGeojson(geojsonFeature); // Set the drawn feature as the current geojson
    setTasks([]);
    setDashboardData({ geoData: [], charts: {} });
    setMessages(prev => [...prev, { role: 'assistant', content: 'Manually selected region displayed on map.' }]);
  }, []); // Empty dependency array

  // --- Render ---
  return (
    <div className="h-screen w-full bg-background text-foreground overflow-hidden flex flex-col">
      {/* Header */}
      <header className="h-16 flex-shrink-0 border-b border-border bg-card px-6 flex items-center justify-between">
        {/* Header Content */}
        <div className="flex items-center gap-3"> <div className="p-2 bg-gradient-to-br from-blue-500 to-cyan-400 rounded-lg shadow-lg"> <Globe className="h-6 w-6 text-white" /> </div> <div> <h1 className="text-xl font-bold text-foreground">GeoScientist</h1> <p className="text-sm text-muted-foreground"> Geospatial Intelligence Platform </p> </div> </div> <div className="flex items-center gap-4"> <div className="flex items-center gap-2 text-sm text-muted-foreground"> <div className={`w-2 h-2 rounded-full ${ loading ? "bg-yellow-500 animate-pulse" : "bg-green-500" }`} /> <span>{loading ? "System Thinking..." : "System Online"}</span> </div> <Card className="px-3 py-1 bg-muted/50"> <span className="text-xs font-medium text-foreground"> Demo Mode </span> </Card> </div>
      </header>

      {/* Main Split Layout */}
      <div className="flex-grow overflow-hidden">
        <ResizablePanelGroup direction="horizontal" className="h-full overflow-hidden">
          {/* Left: Chat Panel */}
          <ResizablePanel defaultSize={30} minSize={25} maxSize={40}>
            <div className="h-full border-r border-border flex flex-col overflow-hidden">
              <div className="p-3 border-b border-border bg-card/50 flex justify-between items-center flex-shrink-0">
                <div className="flex items-center gap-2"> <MessageSquare className="h-4 w-4 text-blue-500" /> <span className="text-sm font-medium text-foreground"> Chat Interface </span> </div>
                {/* Toggle Button */}
                <button onClick={() => setShowMap((prev) => !prev)} className="text-xs text-muted-foreground hover:text-blue-500 transition"> {showMap ? "Switch to Dashboard" : "Switch to Map"} </button>
              </div>
              <div className="flex-grow overflow-auto">
                <ChatInterface messages={messages} loading={loading} onQuerySubmit={handleQuerySubmit} />
              </div>
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          {/* Right: Map AND Dashboard Panel (Conditionally Hidden) */}
          <ResizablePanel defaultSize={70} minSize={60} maxSize={75}>
            {/* Map View Container */}
            <div className={`h-full flex flex-col overflow-hidden ${showMap ? 'block' : 'hidden'}`}>
                <div className="p-3 border-b border-border bg-card/50 flex justify-between items-center flex-shrink-0">
                    <div className="flex items-center gap-2"> <Map className="h-4 w-4 text-blue-500" /> <span className="text-sm font-medium text-foreground"> Interactive Map </span> </div>
                </div>
                <div className="flex-grow overflow-hidden">
                    <MapView onRegionSelect={handleRegionSelect} geojson={geojson} />
                </div>
            </div>

            {/* Dashboard View Container */}
            <div className={`h-full flex flex-col overflow-hidden ${!showMap ? 'block' : 'hidden'}`}>
                <div className="p-3 border-b border-border bg-card/50 flex justify-between items-center flex-shrink-0">
                    <div className="flex items-center gap-2"> <BarChart3 className="h-4 w-4 text-blue-500" /> <span className="text-sm font-medium text-foreground"> Analysis Dashboard </span> </div>
                </div>
                <div className="flex-grow overflow-auto">
                    <DataPanel tasks={tasks} geoData={dashboardData.geoData} charts={dashboardData.charts} />
                </div>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      {/* Footer */}
      <footer className="h-6 flex-shrink-0 bg-muted/30 border-t border-border px-4 flex items-center justify-between text-xs text-muted-foreground">
        {/* Footer Content */}
         <div className="flex items-center gap-4"> <span>{loading ? "Processing Query..." : "Ready"}</span> <span>Zoom: --</span> <span>Coordinates: --</span> </div> <div className="flex items-center gap-4"> <span>© OpenStreetMap contributors</span> <span>v1.0.1</span> </div>
      </footer>
    </div>
  );
}

