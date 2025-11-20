"use client";
import React, { useEffect, useRef, useState, useCallback } from "react";
import maplibregl from "maplibre-gl";
// We are relying on MapboxDraw being loaded globally via CDN script in index.html

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Square } from "lucide-react";

// --- Helper: Calculate Bounds ---
// Calculates the bounding box for various GeoJSON types
const calculateBounds = (geojson: any): maplibregl.LngLatBounds | null => {
  const bounds = new maplibregl.LngLatBounds();
  let geometry = null;
  if (!geojson) return null;

  // Standardize input to handle FeatureCollection, Feature, or raw Geometry
  if (geojson.type === 'FeatureCollection') {
    if (!geojson.features || !Array.isArray(geojson.features) || geojson.features.length === 0) return null;
    // Iterate through all features in a collection
    geojson.features.forEach((feature: any) => {
        geometry = feature?.geometry;
        if (!geometry) return;
        try {
            // Logic to extend bounds based on geometry type
            if (geometry.type === 'Polygon') {
                if (Array.isArray(geometry.coordinates?.[0])) {
                    geometry.coordinates[0].forEach((coord: [number, number]) => {
                        if (Array.isArray(coord) && coord.length === 2 && typeof coord[0] === 'number' && typeof coord[1] === 'number') { bounds.extend([coord[0], coord[1]]); }
                    });
                }
            } else if (geometry.type === 'MultiPolygon') {
                if (Array.isArray(geometry.coordinates)) {
                    geometry.coordinates.forEach((polygon: [number, number][][]) => {
                        if (Array.isArray(polygon?.[0])) {
                            polygon[0].forEach((coord: [number, number]) => {
                                if (Array.isArray(coord) && coord.length === 2 && typeof coord[0] === 'number' && typeof coord[1] === 'number') { bounds.extend([coord[0], coord[1]]); }
                            });
                        }
                    });
                }
            }
            // Add support for Point, LineString if needed
            else if (geometry.type === 'Point') {
                 if (Array.isArray(geometry.coordinates) && geometry.coordinates.length === 2 && typeof geometry.coordinates[0] === 'number' && typeof geometry.coordinates[1] === 'number') {
                     bounds.extend([geometry.coordinates[0], geometry.coordinates[1]]);
                 }
            }
        } catch (e) { console.error("Error extending bounds for feature:", e, feature); }
    });
  } else if (geojson.type === 'Feature') {
    geometry = geojson.geometry;
    // Single Feature logic
    if (!geometry) return null;
     try { if (geometry.type === 'Polygon') { /* ... extend bounds ... */ if (Array.isArray(geometry.coordinates?.[0])) { geometry.coordinates[0].forEach((coord: [number, number]) => { if (Array.isArray(coord) && coord.length === 2 && typeof coord[0] === 'number' && typeof coord[1] === 'number') { bounds.extend([coord[0], coord[1]]); } }); } } else if (geometry.type === 'MultiPolygon') { /* ... extend bounds ... */ if (Array.isArray(geometry.coordinates)) { geometry.coordinates.forEach((polygon: [number, number][][]) => { if (Array.isArray(polygon?.[0])) { polygon[0].forEach((coord: [number, number]) => { if (Array.isArray(coord) && coord.length === 2 && typeof coord[0] === 'number' && typeof coord[1] === 'number') { bounds.extend([coord[0], coord[1]]); } }); } }); } } else if (geometry.type === 'Point') { if (Array.isArray(geometry.coordinates) && geometry.coordinates.length === 2 && typeof geometry.coordinates[0] === 'number' && typeof geometry.coordinates[1] === 'number') { bounds.extend([geometry.coordinates[0], geometry.coordinates[1]]); } } } catch(e) { console.error("Error extending bounds for feature:", e, geometry); return null;}
  } else if (geojson.type === 'Polygon' || geojson.type === 'MultiPolygon' || geojson.type === 'Point') {
    geometry = geojson;
    // Raw Geometry logic
    if (!geometry) return null;
      try { if (geometry.type === 'Polygon') { /* ... extend bounds ... */ if (Array.isArray(geometry.coordinates?.[0])) { geometry.coordinates[0].forEach((coord: [number, number]) => { if (Array.isArray(coord) && coord.length === 2 && typeof coord[0] === 'number' && typeof coord[1] === 'number') { bounds.extend([coord[0], coord[1]]); } }); } } else if (geometry.type === 'MultiPolygon') { /* ... extend bounds ... */ if (Array.isArray(geometry.coordinates)) { geometry.coordinates.forEach((polygon: [number, number][][]) => { if (Array.isArray(polygon?.[0])) { polygon[0].forEach((coord: [number, number]) => { if (Array.isArray(coord) && coord.length === 2 && typeof coord[0] === 'number' && typeof coord[1] === 'number') { bounds.extend([coord[0], coord[1]]); } }); } }); } } else if (geometry.type === 'Point') { if (Array.isArray(geometry.coordinates) && geometry.coordinates.length === 2 && typeof geometry.coordinates[0] === 'number' && typeof geometry.coordinates[1] === 'number') { bounds.extend([geometry.coordinates[0], geometry.coordinates[1]]); } } } catch(e) { console.error("Error extending bounds for geometry:", e, geometry); return null;}
  } else { console.warn("Unsupported GeoJSON type for bounds calculation:", geojson.type); return null; }

  return bounds.isEmpty() ? null : bounds;
};


// --- Helper: Draw GeoJSON ---
// Adds/updates the GeoJSON layer on the map and zooms to it
const drawGeoJSON = (map: maplibregl.Map, geojson: any) => {
  const sourceId = "geojson-source";
  const layerIdFill = "geojson-layer-fill";
  const layerIdOutline = "geojson-layer-outline";
  // console.log("drawGeoJSON: Called with geojson:", geojson); // Debug log (Optional)

  // Cleanup existing layers/source first
  try {
      if (map?.getLayer && map.getLayer(layerIdFill)) map.removeLayer(layerIdFill);
      if (map?.getLayer && map.getLayer(layerIdOutline)) map.removeLayer(layerIdOutline);
      if (map?.getSource && map.getSource(sourceId)) map.removeSource(sourceId);
  } catch(e) { console.warn("Error removing existing geojson layers/source:", e) }

  if (!geojson) { // If geojson is null, we just wanted to clear the layer
      // console.log("drawGeoJSON: Geojson is null, clearing complete."); // Debug log (Optional)
      return;
  }

   // Normalize data structure to FeatureCollection
   let geojsonData = geojson;
   if (geojson.type && !['Feature', 'FeatureCollection'].includes(geojson.type)) {
       geojsonData = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: geojson }] };
   } else if (geojson.type === 'Feature') {
       geojsonData = { type: 'FeatureCollection', features: [geojson] };
   } else if (geojson.type !== 'FeatureCollection' || !Array.isArray(geojsonData.features)) {
       console.warn("Invalid or incompatible GeoJSON passed to drawGeoJSON:", geojson);
       return;
   }
   // console.log("drawGeoJSON: Using normalized geojsonData:", geojsonData); // Debug log (Optional)

  // Ensure map is valid before proceeding
  if (!map || typeof map.addSource !== 'function' || typeof map.addLayer !== 'function' || !map.isStyleLoaded()) {
      console.error("drawGeoJSON: Map object is not ready for adding source/layers.");
      return;
  }

  // Add source and layers
  try {
      map.addSource(sourceId, { type: "geojson", data: geojsonData });
      map.addLayer({ id: layerIdFill, type: "fill", source: sourceId, paint: { "fill-color": "#00aaff", "fill-opacity": 0.3 } });
      map.addLayer({ id: layerIdOutline, type: "line", source: sourceId, paint: { "line-color": "#0077ff", "line-width": 2 } });
      // console.log("drawGeoJSON: Layers added."); // Debug log (Optional)
  } catch(e) {
      console.error("Error adding geojson source/layers:", e);
      // Clean up partial additions if error occurs
      try { if (map.getLayer(layerIdFill)) map.removeLayer(layerIdFill); if (map.getLayer(layerIdOutline)) map.removeLayer(layerIdOutline); if (map.getSource(sourceId)) map.removeSource(sourceId); } catch (cleanupError) { console.error("Error during cleanup after addSource/addLayer failure:", cleanupError); }
      return;
  }

  // Calculate bounds and zoom
  const bounds = calculateBounds(geojsonData);
  // console.log("drawGeoJSON: Calculated bounds:", bounds); // Debug log (Optional)
  if (bounds && map?.fitBounds) {
    // console.log("drawGeoJSON: Fitting map to bounds."); // Debug log (Optional)
    try {
        // Add padding unless it's just a single point
        const padding = geojsonData.features.length === 1 && geojsonData.features[0].geometry?.type === 'Point' ? 0 : 50;
        // If it's a point, use flyTo for a smoother zoom
        if (padding === 0 && geojsonData.features[0].geometry?.coordinates) {
             map.flyTo({ center: geojsonData.features[0].geometry.coordinates, zoom: 10, duration: 1500 }); // Zoom level 10 for points
        } else {
             map.fitBounds(bounds, { padding: padding, duration: 1000, essential: true });
        }
    } catch (fitBoundsError) {
        console.error("Error fitting map bounds:", fitBoundsError);
    }
  } else {
      // console.log("drawGeoJSON: No valid bounds found or map invalid, zoom not performed."); // Debug log (Optional)
  }
};

interface MapViewProps {
  onRegionSelect?: (geojsonFeature: any | null) => void; // Allow null for clearing
  geojson?: any;
}

declare global { interface Window { MapboxDraw: any; } }

const MapView: React.FC<MapViewProps> = ({ onRegionSelect, geojson }) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const draw = useRef<any | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);

  // Callback for when a polygon drawing is completed
  const updateRegion = useCallback((e: { features: any[] }) => {
      console.log("draw.create event triggered:", e);
      const currentMap = map.current;
      const currentDraw = draw.current;
      if (!currentMap || !currentDraw) {
          console.warn("updateRegion called but map or draw ref is not ready.");
          return;
      }

      // Check if a valid polygon feature was created
      if (e.features.length > 0 && e.features[0].geometry?.type === "Polygon") {
          const feature = e.features[0];
          console.log("Polygon created:", feature);

          // Exit drawing mode IMMEDIATELY. This is key for double-click/finish.
          const currentMode = currentDraw.getMode();
          if (currentMode === 'draw_polygon') {
              currentDraw.changeMode("simple_select");
              console.log("Changed draw mode to simple_select");
          }
          currentMap.getCanvas().style.cursor = ""; // Reset cursor
          setIsDrawing(false); // Update React state

          // Pass the completed polygon feature up
          if (onRegionSelect) {
              console.log("Calling onRegionSelect with feature:", feature);
              onRegionSelect(feature);
          }
      } else {
           console.log("Draw event did not produce a valid polygon.");
           // Still ensure exit from draw mode if something unexpected happened
           const currentMode = currentDraw.getMode();
           if (currentMode === 'draw_polygon') {
                currentDraw.changeMode("simple_select");
           }
           currentMap.getCanvas().style.cursor = "";
           setIsDrawing(false);
      }
  }, [onRegionSelect]);


  // Effect for map initialization
  useEffect(() => {
    // Check for MapboxDraw library
    if (typeof window.MapboxDraw === 'undefined') {
        console.error("MapboxDraw is not loaded. Ensure CDN script/link tags are in index.html.");
        return;
    }
    // Prevent re-initialization
    if (map.current || !mapContainer.current) return;
    console.log("Initializing map...");

    let isComponentMounted = true; // Flag for async operations

    // Initialize map instance
    const mapInstance = new maplibregl.Map({
      container: mapContainer.current,
      style: { version: 8, sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "© OpenStreetMap contributors", }, }, layers: [ { id: "osm", type: "raster", source: "osm", }, ], },
      center: [0, 20], zoom: 1.5, attributionControl: false,
    });
    map.current = mapInstance;

    // Add map controls
    mapInstance.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    mapInstance.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    // Initialize Draw control instance
    const drawInstance = new window.MapboxDraw({
      displayControlsDefault: false, controls: { polygon: false, trash: false },
      styles: [ { 'id': 'gl-draw-polygon-fill-active', 'type': 'fill', 'filter': ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'true']], 'paint': { 'fill-color': '#3b82f6', 'fill-opacity': 0.1 } }, { 'id': 'gl-draw-polygon-stroke-active', 'type': 'line', 'filter': ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'true']], 'layout': { 'line-cap': 'round', 'line-join': 'round' }, 'paint': { 'line-color': '#3b82f6', 'line-dasharray': [0.2, 2], 'line-width': 2 } }, { 'id': 'gl-draw-vertex-point-active', 'type': 'circle', 'filter': ['all', ['==', '$type', 'Point'], ['==', 'meta', 'vertex'], ['==', 'active', 'true']], 'paint': { 'circle-radius': 5, 'circle-color': '#FFF', 'circle-stroke-width': 2, 'circle-stroke-color': '#3b82f6' } }, { 'id': 'gl-draw-polygon-fill-inactive', 'type': 'fill', 'filter': ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'false']], 'paint': { 'fill-color': '#3b82f6', 'fill-opacity': 0.1 } }, { 'id': 'gl-draw-polygon-stroke-inactive', 'type': 'line', 'filter': ['all', ['==', '$type', 'Polygon'], ['==', 'active', 'false']], 'layout': { 'line-cap': 'round', 'line-join': 'round' }, 'paint': { 'line-color': '#3b82f6', 'line-width': 2 } }, ]
    });
    draw.current = drawInstance;
    mapInstance.addControl(drawInstance as unknown as maplibregl.IControl, 'top-left');
    console.log("MapboxDraw control added.");

    // **REFINED LISTENER LOGIC**: Use 'once' for load, ensure listener attached after load
    const onLoad = () => {
        if (!isComponentMounted || !mapInstance) return; // Check mount status and instance
        console.log("Map 'load' event fired. Setting mapLoaded and attaching draw.create.");
        setMapLoaded(true);
        // Remove potential stale listeners before adding
        mapInstance.off("draw.create", updateRegion);
        mapInstance.on("draw.create", updateRegion);
    };
    // Use 'once' to ensure onLoad logic runs only the first time the map loads fully
    mapInstance.once("load", onLoad);

    // Cleanup function
    return () => {
        isComponentMounted = false; // Set flag on unmount
        console.log("MapView cleanup running.");
        // Use local instances for reliable cleanup
        mapInstance?.off("load", onLoad); // Remove load listener
        mapInstance?.off("draw.create", updateRegion); // Remove draw listener
        if (mapInstance && drawInstance) {
             try {
                 if (typeof mapInstance.hasControl === 'function' && mapInstance.hasControl(drawInstance) && typeof mapInstance.removeControl === 'function') {
                    console.log("Removing MapboxDraw control.");
                    mapInstance.removeControl(drawInstance);
                 }
             } catch (e) { console.warn("Could not remove MapboxDraw control during cleanup:", e); }
        }
        console.log("Removing map instance.");
        mapInstance?.remove();
        // Clear refs
        map.current = null;
        draw.current = null;
    };
  // updateRegion is stable
  }, [updateRegion]);


  // Effect for handling incoming geojson prop (Zoom-to-region)
  useEffect(() => {
    const currentMap = map.current;
    // Only draw/zoom if map is loaded and user is NOT currently drawing
    if (currentMap && currentMap.isStyleLoaded() && mapLoaded && !isDrawing) {
      if (geojson) {
        // Clear any leftover manual drawings from Draw control before adding API/query result
        draw.current?.deleteAll();
        drawGeoJSON(currentMap, geojson);
      } else {
        // Clear the data layer if geojson prop becomes null
        drawGeoJSON(currentMap, null);
      }
    }
  }, [geojson, mapLoaded, isDrawing]); // Include isDrawing dependency


  // onClick handler for the draw button (Original logic preserved)
  const startDrawing = () => {
    if (!draw.current?.changeMode || !map.current) {
        console.warn("Draw control or map not ready for startDrawing");
        return;
    }

    if (!isDrawing) {
      console.log("Entering draw_polygon mode.");
      draw.current.deleteAll(); // Clear previous drawings/data
      draw.current.changeMode("draw_polygon"); // Enter drawing mode
      map.current.getCanvas().style.cursor = "crosshair"; // Change cursor
      setIsDrawing(true);
      // Clear the geojson prop from parent when starting manual draw
      // This prevents the map from immediately trying to zoom to old data
      if (onRegionSelect) { onRegionSelect(null); }
    } else {
      console.log("Exiting draw mode, changing to simple_select.");
      // If already drawing, cancel drawing
      draw.current.changeMode("simple_select"); // Exit drawing mode
      map.current.getCanvas().style.cursor = ""; // Reset cursor
      setIsDrawing(false);
    }
  };

  // JSX structure preserved
  return (
    <div className="relative w-full h-full rounded-lg overflow-hidden">
      <div ref={mapContainer} className="absolute inset-0" />
        {/* Draw Button */}
        {mapLoaded && (
             <div className="absolute top-4 left-4 space-y-2 z-10">
               <Card className="p-1 bg-card/80 backdrop-blur-sm border-border">
                 <Button
                    variant={isDrawing ? "secondary" : "ghost"}
                    size="sm"
                    onClick={startDrawing} // Uses original handler
                    className="w-10 h-10 p-2"
                    title={isDrawing ? "Cancel drawing" : "Draw polygon"}
                 > <Square className="h-5 w-5" /> </Button>
               </Card>
             </div>
        )}
      {/* Drawing Instructions */}
      {isDrawing && (
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 z-10">
          <Card className="px-4 py-2 bg-blue-600/90 backdrop-blur-sm border-blue-500 shadow-lg">
            <span className="text-sm text-white font-medium"> Click to add points. Click first point or double-click to finish. </span>
          </Card>
        </div>
      )}
    </div>
  );
};

export default MapView;

