import { useState } from "react";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import ChatInterface from "@/components/ChatInterface";
import MapView from "@/components/MapView";
import DataPanel from "@/components/DataPanel"; // <-- Component is correctly imported
import { Card } from "@/components/ui/card";
import { Globe, MessageSquare, BarChart3 } from "lucide-react";

// You can use a single GeoJSON type for simplicity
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

  // 🆕 Updated `handleGeoQuery` to fetch data from the backend
  const handleGeoQuery = async (query: string): Promise<void> => {
    setLoading(true);
    setGeoData(null); // Clear previous data
    setCurrentTasks([]); // Clear previous tasks

    try {
      // Send the user query to your backend API
      const response = await fetch("http://localhost:3001/api/geospatial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });

      if (!response.ok) {
        throw new Error("Server communication failed.");
      }

      const data = await response.json();

      // Update state with the received GeoJSON data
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

  // ✅ Keep this function to handle manual polygon drawing
  const handleRegionSelect = (geojson_data: any): void => {
    console.log("Manual polygon selected:", geojson_data);
    setGeoData(geojson_data);
  };

  return (
    <div className="h-screen w-full bg-background text-foreground overflow-hidden">
      {/* Header */}
      <header className="h-16 border-b border-border bg-card px-6 flex items-center justify-between">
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

      {/* Main Content */}
      <div className="h-[calc(100vh-4rem)]">
        <ResizablePanelGroup direction="horizontal" className="h-full">
          {/* Chat Panel */}
          <ResizablePanel defaultSize={25} minSize={20} maxSize={40}>
            <div className="h-full border-r border-border">
              <div className="p-3 border-b border-border bg-card/50">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-geo-primary" />
                  <span className="text-sm font-medium text-foreground">
                    Chat Interface
                  </span>
                </div>
              </div>
              <ChatInterface
                onGeoQuery={handleGeoQuery}
                onTaskGenerated={handleTaskGenerated}
              />
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          {/* Map Panel */}
          <ResizablePanel defaultSize={50} minSize={30}>
            <div className="h-full border-r border-border">
              <div className="p-3 border-b border-border bg-card/50">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-geo-primary" />
                  <span className="text-sm font-medium text-foreground">
                    Interactive Map
                  </span>
                  <div className="ml-auto flex items-center gap-2">
                    <div className="w-2 h-2 bg-geo-primary rounded-full animate-pulse" />
                    <span className="text-xs text-muted-foreground">Live</span>
                  </div>
                </div>
              </div>
              <MapView onRegionSelect={handleRegionSelect} geojson={geoData} />
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          {/* Data Panel */}
          <ResizablePanel defaultSize={25} minSize={20} maxSize={40}>
            <div className="h-full">
              <div className="p-3 border-b border-border bg-card/50">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-geo-primary" />
                  <span className="text-sm font-medium text-foreground">
                    Analysis Dashboard
                  </span>
                </div>
              </div>
              {/* ✅ Call DataPanel here and pass necessary props */}
              <DataPanel geoData={geoData} tasks={currentTasks} /> 
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      {/* Status Bar */}
      <div className="h-6 bg-muted/30 border-t border-border px-4 flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-4">
          <span>{loading ? "Processing Query..." : "Ready"}</span>
          <span>Zoom: 1:50,000</span>
          <span>Coordinates: 0°00'00"N, 0°00'00"E</span>
        </div>
        <div className="flex items-center gap-4">
          <span>© OpenStreetMap contributors</span>
          <span>v1.0.0</span>
        </div>
      </div>
    </div>
  );
}