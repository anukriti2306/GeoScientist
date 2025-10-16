"use client";
import React, { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import MapboxDraw from "@mapbox/mapbox-gl-draw";


import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Square } from "lucide-react";


const drawGeoJSON = (map: maplibregl.Map, geojson: any) => { 
  const sourceId = "geojson-source";
  const layerId = "geojson-layer";

  // If the source and layer already exist, remove them to avoid duplicates
  if (map.getLayer(layerId)) {
    map.removeLayer(layerId);
  }
  if (map.getSource(sourceId)) {
    map.removeSource(sourceId);
  }

  // Add the new GeoJSON source
  map.addSource(sourceId, {
    type: "geojson",
    data: geojson,
  });

  // Add a new fill layer to render the polygons
  map.addLayer({
    id: layerId,
    type: "fill",
    source: sourceId,
    paint: {
      "fill-color": "#00aaff",
      "fill-opacity": 0.5,
      "fill-outline-color": "#0077ff",
    },
  });

  // Fit the map view to the bounds of the new data
  const bounds = new maplibregl.LngLatBounds();
  
  // 🚀 CRITICAL FIX: Ensure 'geojson' is treated as a FeatureCollection before accessing 'features'
  // and ensure 'features' is an array. This addresses the "Property 'features' does not exist" error.
  if (geojson && geojson.features && Array.isArray(geojson.features)) { 
    geojson.features.forEach((feature: any) => {
      // 🚩 Cast to 'any' for safe property access inside the loop
      if (feature.geometry && feature.geometry.type === "Polygon") {
        // Since we are using 'any' now, we can access coordinates directly
        feature.geometry.coordinates[0].forEach((coord: [number, number]) => { 
          bounds.extend(new maplibregl.LngLat(coord[0], coord[1]));
        });
      }
    });
  }

  if (!bounds.isEmpty()) {
    map.fitBounds(bounds, {
      padding: 50,
    });
  }
};

interface MapViewProps {
  onRegionSelect?: (bounds: maplibregl.LngLatBounds) => void;
  // Use 'any' to match the usage in the component
  geojson?: any; 
}

const MapView: React.FC<MapViewProps> = ({ onRegionSelect, geojson }) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const draw = useRef<MapboxDraw | null>(null);

  const [mapLoaded, setMapLoaded] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);

  useEffect(() => {
    if (!mapContainer.current) return;

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            attribution: "© OpenStreetMap contributors",
          },
        },
        layers: [
          {
            id: "osm",
            type: "raster",
            source: "osm", 
          },
        ],
      },
      center: [0, 20],
      zoom: 2,
      attributionControl: false,
    });

    map.current.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      "top-right"
    );
    map.current.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-right"
    );

    draw.current = new MapboxDraw({
      displayControlsDefault: false,
      controls: {},
      styles: [
        {
          id: "gl-draw-polygon-fill",
          type: "fill",
          paint: { "fill-color": "#00aaff", "fill-opacity": 0.3 },
        },
        {
          id: "gl-draw-polygon-stroke",
          type: "line",
          paint: { "line-color": "#00aaff", "line-width": 2 },
        },
        {
          id: "gl-draw-polygon-and-line-vertex-halo-active",
          type: "circle",
          paint: { "circle-radius": 6, "circle-color": "#fff" },
        },
        {
          id: "gl-draw-polygon-and-line-vertex-active",
          type: "circle",
          paint: { "circle-radius": 4, "circle-color": "#00aaff" },
        },
      ],
    });

    map.current.addControl(draw.current as unknown as maplibregl.IControl);

    map.current.on("load", () => {
      setMapLoaded(true);
    });

    map.current.on("draw.create", updateRegion);
    map.current.on("draw.update", updateRegion);

    function updateRegion() {
      if (!draw.current || !onRegionSelect) return;
      const data = draw.current.getAll();
      
      if (data.features.length > 0 && data.features[0].geometry.type === "Polygon") {
        const feature = data.features[0];
        
        // 🚀 FINAL FIX: Accessing coordinates safely (feature.geometry is implicitly 'any' here)
        // This is safe because of the 'feature.geometry.type === "Polygon"' check.
        const coordinates = (feature.geometry as any).coordinates[0]; 
        
        const bounds = new maplibregl.LngLatBounds();
        
        coordinates.forEach((coord: [number, number]) => {
          bounds.extend(new maplibregl.LngLat(coord[0], coord[1]));
        });
        
        // CRITICAL FIX FOR INFINITE LOOP: Cleanup Mapbox Draw state *first*
        draw.current.changeMode("simple_select");
        if (map.current) {
          map.current.getCanvas().style.cursor = ""; 
        }
        setIsDrawing(false); 
        
        // Then call the external state update.
        if (!bounds.isEmpty()) {
          onRegionSelect(bounds);
        }
      }
    }

    return () => {
      map.current?.remove();
    };
  }, []); 

  // Use a separate useEffect to handle GeoJSON updates
  useEffect(() => {
    // 💥 Guard against null/undefined GeoJSON
    if (geojson && geojson.features && map.current && map.current.isStyleLoaded()) {
      drawGeoJSON(map.current, geojson);
    }
  }, [geojson]);

  const startDrawing = () => {
    if (!draw.current || !map.current) return;

    if (!isDrawing) {
      draw.current.deleteAll();
      draw.current.changeMode("draw_polygon");
      map.current.getCanvas().style.cursor = "crosshair";
    } else {
      draw.current.changeMode("simple_select");
      if (map.current) {
        map.current.getCanvas().style.cursor = ""; 
      }
    }

    setIsDrawing(!isDrawing);
  };

  return (
    <div className="relative w-full h-full rounded-lg overflow-hidden">
      <div ref={mapContainer} className="absolute inset-0" />

      <div className="absolute top-4 left-4 space-y-2">
        <Card className="p-2 bg-map-control/90 backdrop-blur-sm border-map-border">
          <div className="flex flex-col space-y-2">
            <Button variant="ghost" size="sm" onClick={startDrawing}>
              <Square className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      </div>

      {isDrawing && (
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2">
          <Card className="px-4 py-2 bg-geo-primary/90 backdrop-blur-sm">
            <span className="text-sm text-white font-medium">
              Click to add points, double-click to finish polygon
            </span>
          </Card>
        </div>
      )}
    </div>
  );
};

export default MapView;