import React from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../../expo-app/app/config/colors';
import { widthPercentageToDP as wp, heightPercentageToDP as hp } from 'react-native-responsive-screen';

interface MapControlsProps {
  onLocateMe: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onToggleLayer?: () => void;
  currentZoom?: number;
  maxZoom?: number;
  minZoom?: number;
}

const MapControls: React.FC<MapControlsProps> = ({
  onLocateMe,
  onZoomIn,
  onZoomOut,
  onToggleLayer,
  currentZoom = 14,
  maxZoom = 19,
  minZoom = 1,
}) => {
  return (
    <View style={styles.container}>
      {/* Locate Me Button */}
      <TouchableOpacity
        style={[styles.controlButton, styles.locateButton]}
        onPress={onLocateMe}
        activeOpacity={0.8}
      >
        <MaterialIcons
          name="my-location"
          size={wp('5%')}
          color={Colors.textPrimary}
        />
      </TouchableOpacity>

      {/* Layer Toggle Button */}
      {onToggleLayer && (
        <TouchableOpacity
          style={styles.controlButton}
          onPress={onToggleLayer}
          activeOpacity={0.8}
        >
          <MaterialIcons
            name="layers"
            size={wp('5%')}
            color={Colors.textPrimary}
          />
        </TouchableOpacity>
      )}

      {/* Zoom Controls */}
      <View style={styles.zoomContainer}>
        <TouchableOpacity
          style={[
            styles.zoomButton,
            currentZoom >= maxZoom && styles.disabledButton,
          ]}
          onPress={onZoomIn}
          disabled={currentZoom >= maxZoom}
          activeOpacity={0.8}
        >
          <MaterialIcons
            name="add"
            size={wp('4%')}
            color={currentZoom >= maxZoom ? Colors.neutral[400] : Colors.textPrimary}
          />
        </TouchableOpacity>

        <View style={styles.zoomSeparator} />

        <TouchableOpacity
          style={[
            styles.zoomButton,
            currentZoom <= minZoom && styles.disabledButton,
          ]}
          onPress={onZoomOut}
          disabled={currentZoom <= minZoom}
          activeOpacity={0.8}
        >
          <MaterialIcons
            name="remove"
            size={wp('4%')}
            color={currentZoom <= minZoom ? Colors.neutral[400] : Colors.textPrimary}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    right: wp('4%'),
    top: '50%',
    transform: [{ translateY: -hp('8%') }],
    zIndex: 10,
    gap: wp('2%'),
  },
  controlButton: {
    width: wp('12%'),
    height: wp('12%'),
    borderRadius: wp('6%'),
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  locateButton: {
    backgroundColor: Colors.accentBlue,
  },
  zoomContainer: {
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('6%'),
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  zoomButton: {
    width: wp('12%'),
    height: wp('12%') / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceLight,
  },
  zoomSeparator: {
    height: 1,
    backgroundColor: Colors.neutral[200],
    width: '80%',
    alignSelf: 'center',
  },
  disabledButton: {
    opacity: 0.5,
  },
});

export default MapControls;