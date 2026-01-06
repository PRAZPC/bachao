import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Dimensions, Text } from 'react-native';
import { WebView } from 'react-native-webview';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface OpenStreetMapProps {
  latitude: number;
  longitude: number;
  zoom?: number;
  showUserLocation?: boolean;
  showZoomControls?: boolean;
  markers?: Array<{
    lat: number;
    lon: number;
    title?: string;
    color?: string;
    icon?: string;
  }>;
  onMapReady?: () => void;
  onMapClick?: (data: { latitude: number; longitude: number }) => void;
  tileLayer?: 'osm' | 'cartodb' | 'cyclosm' | 'hot' | 'wikimedia';
}

const OpenStreetMap: React.FC<OpenStreetMapProps> = ({
  latitude,
  longitude,
  zoom = 14,
  showUserLocation = true,
  markers = [],
  onMapReady,
  onMapClick,
  showZoomControls = false,
  tileLayer = 'osm' // Default to standard OSM tiles
}) => {
  const webViewRef = useRef<WebView>(null);

  // Get tile layer URL based on selection
  const getTileLayer = () => {
    switch (tileLayer) {
      case 'cartodb':
        return {
          url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
        };
      case 'cyclosm':
        return {
          url: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, <a href="https://github.com/cyclosm/cyclosm-cartocss-style/releases" title="CyclOSM - OpenStreetMap Carto CSS style">CyclOSM</a>'
        };
      case 'hot':
        return {
          url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, Tiles style by <a href="https://www.hotosm.org/" target="_blank">Humanitarian OpenStreetMap Team</a> hosted by <a href="https://openstreetmap.fr/" target="_blank">OpenStreetMap France</a>'
        };
      case 'wikimedia':
        return {
          url: 'https://maps.wikimedia.org/osm-intl/{z}/{x}/{y}{r}.png',
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        };
      default: // 'osm'
        return {
          url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        };
    }
  };

  // Generate HTML with OpenStreetMap
  const generateMapHTML = () => {
    const { url, attribution } = getTileLayer();
    
    const userIcon = `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10" fill="#FF3B30" fill-opacity="0.8"/>
        <circle cx="12" cy="12" r="5" fill="#FF3B30"/>
        <circle cx="12" cy="12" r="2" fill="#FFFFFF"/>
      </svg>
    `)}`;

    const guardianIcon = `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10" fill="#4CD964" fill-opacity="0.8"/>
        <path d="M12 2L4 7v4c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-8-5z" fill="#4CD964"/>
      </svg>
    `)}`;

    const incidentIcon = `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="10" fill="#FF9500" fill-opacity="0.8"/>
        <path d="M13 14h-2v-4h2v4zm0-6h-2V6h2v2z" fill="#FFFFFF"/>
      </svg>
    `)}`;

    // Create markers HTML
    const markersHTML = markers.map((marker, index) => {
      const icon = marker.icon === 'guardian' ? guardianIcon : 
                   marker.icon === 'incident' ? incidentIcon : 
                   userIcon;
      
      return `
        L.marker([${marker.lat}, ${marker.lon}], {
          icon: L.icon({
            iconUrl: '${icon}',
            iconSize: [24, 24],
            iconAnchor: [12, 24],
            popupAnchor: [0, -24]
          })
        }).addTo(map)
        ${marker.title ? `.bindPopup('<b>${marker.title}</b>')` : ''};
      `;
    }).join('\n');

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
          crossorigin=""/>
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
          integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
          crossorigin=""></script>
        <style>
          * { margin: 0; padding: 0; }
          body, html { width: 100%; height: 100%; overflow: hidden; }
          #map { width: 100%; height: 100%; }
          .leaflet-control-attribution { 
            font-size: 10px !important; 
            background-color: rgba(255, 255, 255, 0.8) !important;
            padding: 2px 5px !important;
          }
          
          /* Custom CSS for better mobile experience */
          .leaflet-container {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
          }
          
          /* User location pulsing effect */
          @keyframes pulse {
            0% { transform: scale(0.8); opacity: 1; }
            70% { transform: scale(1.5); opacity: 0.7; }
            100% { transform: scale(0.8); opacity: 1; }
          }
          
          .user-location-pulse {
            background: rgba(255, 59, 48, 0.3);
            border-radius: 50%;
            width: 40px;
            height: 40px;
            position: absolute;
            left: -7px;
            top: -7px;
            animation: pulse 2s infinite;
          }

          .leaflet-control-zoom {
  display: none !important;
}

        </style>
      </head>
      <body>
        <div id="map"></div>
        
        <script>
          // Initialize map
          var map = L.map('map').setView([${latitude}, ${longitude}], ${zoom});
          
          // Add FREE tile layer - NO AUTHENTICATION REQUIRED
          L.tileLayer('${url}', {
            attribution: '${attribution}',
            maxZoom: 19,
            detectRetina: true
          }).addTo(map);
          
          // Add user location marker with pulsing effect
          ${showUserLocation ? `
            var userIcon = L.divIcon({
              html: '<div class="user-location-pulse"></div><div style="width: 20px; height: 20px; background: #FF3B30; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 10px rgba(0,0,0,0.3);"></div>',
              iconSize: [40, 40],
              iconAnchor: [20, 20],
              className: 'user-location-icon'
            });
            
            var userMarker = L.marker([${latitude}, ${longitude}], {
              icon: userIcon,
              zIndexOffset: 1000
            }).addTo(map);
          ` : ''}
          
          // Add custom markers
          ${markersHTML}
          
          // Fit bounds if we have multiple markers
          ${markers.length > 1 ? `
            var bounds = L.latLngBounds(${markers.map(m => `[${m.lat}, ${m.lon}]`).join(', ')});
            ${showUserLocation ? `bounds.extend([${latitude}, ${longitude}]);` : ''}
            map.fitBounds(bounds, { padding: [50, 50] });
          ` : ''}
          
          // Send message when map is ready
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'MAP_READY',
            data: { latitude: ${latitude}, longitude: ${longitude} }
          }));
          
          // Handle map clicks
          map.on('click', function(e) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'MAP_CLICK',
              data: { 
                latitude: e.latlng.lat,
                longitude: e.latlng.lng
              }
            }));
          });
          
          // Handle location found
          map.locate({setView: false, maxZoom: 16});
          
          map.on('locationfound', function(e) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'LOCATION_FOUND',
              data: { 
                latitude: e.latlng.lat,
                longitude: e.latlng.lng,
                accuracy: e.accuracy
              }
            }));
          });
          
          // Handle location error
          map.on('locationerror', function(e) {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'LOCATION_ERROR',
              data: { message: e.message }
            }));
          });
          
          // Handle zoom events
          map.on('zoomend', function() {
            window.ReactNativeWebView.postMessage(JSON.stringify({
              type: 'ZOOM_CHANGED',
              data: { zoom: map.getZoom() }
            }));
          });
        </script>
      </body>
      </html>
    `;
  };

  const handleMessage = (event: any) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      
      switch (message.type) {
        case 'MAP_READY':
          console.log('OpenStreetMap is ready');
          onMapReady?.();
          break;
          
        case 'MAP_CLICK':
          console.log('Map clicked at:', message.data);
          onMapClick?.(message.data);
          break;
          
        case 'LOCATION_FOUND':
          console.log('Location found:', message.data);
          break;
          
        case 'LOCATION_ERROR':
          console.log('Location error:', message.data);
          break;
          
        case 'ZOOM_CHANGED':
          console.log('Zoom level:', message.data.zoom);
          break;
      }
    } catch (error) {
      console.log('Error parsing message:', error);
    }
  };

  // Update map location when props change
  useEffect(() => {
    if (webViewRef.current) {
      const script = `
        map.setView([${latitude}, ${longitude}], ${zoom});
        
        // Update user marker
        if (typeof userMarker !== 'undefined') {
          userMarker.setLatLng([${latitude}, ${longitude}]);
        }
      `;
      
      webViewRef.current.injectJavaScript(script);
    }
  }, [latitude, longitude, zoom]);

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        source={{ html: generateMapHTML() }}
        style={styles.webview}
        onMessage={handleMessage}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        startInLoadingState={true}
        scalesPageToFit={true}
        mixedContentMode="always"
        originWhitelist={['*']}
        onError={(error) => console.log('WebView error:', error)}
        onHttpError={(error) => console.log('HTTP error:', error)}
        renderError={(errorDomain, errorCode, errorDesc) => (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>Map failed to load: {errorDesc}</Text>
          </View>
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  webview: {
    flex: 1,
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
  },
  errorText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    padding: 20,
  },
});

export default OpenStreetMap;