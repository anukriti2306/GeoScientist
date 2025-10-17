"use client";
import { useState } from "react";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable";
import ChatInterface from "@/components/ChatInterface";
import MapView from "@/components/MapView";
import DataPanel from "@/components/DataPanel";
import { Card } from "@/components/ui/card";
import { Globe, MessageSquare, BarChart3, Map } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface GeoJSON {
  type: string;
  features: Array<any>;
}

interface Task {
  id: number;
  description: string;
  status: "pending" | "completed";
  result?: string;
}

export default function Index() {
  const [geoData, setGeoData] = useState<GeoJSON | null>(null);
  const [currentTasks, setCurrentTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [showMap, setShowMap] = useState(true); // toggle between Map and Dashboard

  const handleGeoQuery = async (query: string): Promise<void> => {
    setLoading(true);
    setGeoData(null);
    setCurrentTasks([]);

    try {
      const response = await fetch("http://localhost:3001/api/geospatial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });

      if (!response.ok) throw new Error("Server communication failed.");
      const data = await response.json();

      if (data.geojson) {
        setGeoData(data.geojson);
        console.log("GeoJSON data received:", data.geojson);
      } else {
        setGeoData(null);
      }
    } catch (error) {
      console.error("Error fetching geospatial data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleTaskGenerated = (tasks: Task[]): void => {
    setCurrentTasks(tasks);
  };

  const handleRegionSelect = (geojson_data: any): void => {
    console.log("Manual polygon selected:", geojson_data);
    setGeoData(geojson_data);
  };

  return (
    <div className="h-screen w-full bg-background text-foreground overflow-hidden flex flex-col">
      {/* Header */}
      <header className="h-16 flex-shrink-0 border-b border-border bg-card px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-primary rounded-lg shadow-geo">
            <Globe className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">GeoScientist</h1>
            <p className="text-sm text-muted-foreground">
              Geospatial Intelligence Platform
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <div
              className={`w-2 h-2 rounded-full ${
                loading ? "bg-warning animate-pulse" : "bg-success"
              }`}
            />
            <span>{loading ? "System Thinking..." : "System Online"}</span>
          </div>
          <Card className="px-3 py-1 bg-muted/50">
            <span className="text-xs font-medium text-foreground">
              Demo Mode
            </span>
          </Card>
        </div>
      </header>

      {/* Main Split Layout */}
      <div className="flex-grow overflow-hidden">
        <ResizablePanelGroup
          direction="horizontal"
          className="h-full overflow-hidden"
        >
          {/* Left: Chat */}
          <ResizablePanel defaultSize={50} minSize={40} maxSize={60}>
            <div className="h-full border-r border-border flex flex-col overflow-hidden">
              <div className="p-3 border-b border-border bg-card/50 flex justify-between items-center flex-shrink-0">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-geo-primary" />
                  <span className="text-sm font-medium text-foreground">
                    Chat Interface
                  </span>
                </div>
                {/* Toggle Button for Map/Dashboard */}
                <button
                  onClick={() => setShowMap((prev) => !prev)}
                  className="text-xs text-muted-foreground hover:text-geo-primary transition"
                >
                  {showMap ? "Switch to Dashboard" : "Switch to Map"}
                </button>
              </div>

              <div className="flex-grow overflow-auto">
                <ChatInterface
                  onGeoQuery={handleGeoQuery}
                  onTaskGenerated={handleTaskGenerated}
                />
              </div>
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          {/* Right: Map OR Dashboard */}
          <ResizablePanel defaultSize={50} minSize={40} maxSize={60}>
            <AnimatePresence mode="wait">
              {showMap ? (
                <motion.div
                  key="map"
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -40 }}
                  transition={{ duration: 0.25 }}
                  className="h-full flex flex-col overflow-hidden"
                >
                  <div className="p-3 border-b border-border bg-card/50 flex justify-between items-center flex-shrink-0">
                    <div className="flex items-center gap-2">
                      <Map className="h-4 w-4 text-geo-primary" />
                      <span className="text-sm font-medium text-foreground">
                        Interactive Map
                      </span>
                    </div>
                  </div>
                  <div className="flex-grow overflow-hidden">
                    <MapView
                      onRegionSelect={handleRegionSelect}
                      geojson={geoData}
                    />
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="dashboard"
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -40 }}
                  transition={{ duration: 0.25 }}
                  className="h-full flex flex-col overflow-hidden"
                >
                  <div className="p-3 border-b border-border bg-card/50 flex justify-between items-center flex-shrink-0">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-geo-primary" />
                      <span className="text-sm font-medium text-foreground">
                        Analysis Dashboard
                      </span>
                    </div>
                  </div>
                  <div className="flex-grow overflow-auto">
                    <DataPanel geoData={geoData} tasks={currentTasks} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      {/* Footer */}
      <footer className="h-6 flex-shrink-0 bg-muted/30 border-t border-border px-4 flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-4">
          <span>{loading ? "Processing Query..." : "Ready"}</span>
          <span>Zoom: 1:50,000</span>
          <span>Coordinates: 0°00'00"N, 0°00'00"E</span>
        </div>
        <div className="flex items-center gap-4">
          <span>© OpenStreetMap contributors</span>
          <span>v1.0.0</span>
        </div>
      </footer>
    </div>
  );
}