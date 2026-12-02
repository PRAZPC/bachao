// frontend/app/expo-apps/app/(online)/guardian-acceptance.tsx
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  SafeAreaView,
  Dimensions,
  Platform,
  Image,
  ScrollView,
  Animated,
  Easing,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import { useRouter, useLocalSearchParams } from 'expo-router';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../config/colors';
import WebView from 'react-native-webview';
import { 
  getEmergencyTypeById,
  getSubEmergencyTypeById,
  getEmergencyNumber,
  type EmergencyTypeId 
} from '../data/emergencyData';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Mock guardian data - in real app, this would come from API
const GUARDIAN_PROFILES = {
  'medical': [
    {
      id: 'g1',
      name: 'Dr. Sujal Koirala',
      role: 'Senior Emergency Doctor',
      organization: 'Kathmandu Medical College',
      experience: '15 years',
      rating: 4.9,
      responseTime: '2-5 minutes',
      phone: '+977 984-XXXXXXX',
      avatar: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=400&h=400&fit=crop',
      badge: 'Verified Doctor',
      location: 'Near Kathmandu Durbar Square',
      distance: '1.2 km',
      vehicle: 'Ambulance KA 12 AB 1234',
      specializations: ['Emergency Medicine', 'Trauma Care', 'CPR Certified']
    }
  ],
  'police': [
    {
      id: 'g2',
      name: 'Inspector Rajesh Shrestha',
      role: 'Police Inspector',
      organization: 'Kathmandu Metropolitan Police',
      experience: '12 years',
      rating: 4.8,
      responseTime: '3-6 minutes',
      phone: '+977 985-XXXXXXX',
      avatar: 'https://images.unsplash.com/photo-1586511925558-a4c6376fe65f?w=400&h=400&fit=crop',
      badge: 'Official Police ID',
      location: 'Police Headquarters, Kathmandu',
      distance: '2.5 km',
      vehicle: 'Police Patrol KA 01 PA 1234',
      specializations: ['Law Enforcement', 'Crisis Management', 'First Aid']
    }
  ],
  'fire': [
    {
      id: 'g3',
      name: 'Captain Bikash Thapa',
      role: 'Fire & Rescue Captain',
      organization: 'Kathmandu Fire Department',
      experience: '18 years',
      rating: 4.9,
      responseTime: '4-7 minutes',
      phone: '+977 986-XXXXXXX',
      avatar: 'https://images.unsplash.com/photo-1576086213369-97a306d36557?w=400&h=400&fit=crop',
      badge: 'Fire Department ID',
      location: 'Central Fire Station, Kathmandu',
      distance: '3.1 km',
      vehicle: 'Fire Engine KA 01 FE 5678',
      specializations: ['Fire Suppression', 'Rescue Operations', 'Hazard Control']
    }
  ],
  'guardian': [
    {
      id: 'g4',
      name: 'Sujal Koirala',
      role: 'Certified Guardian',
      organization: 'Community Emergency Response',
      experience: '8 years',
      rating: 4.7,
      responseTime: '5-8 minutes',
      phone: '+977 987-XXXXXXX',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=400&fit=crop',
      badge: 'Verified Guardian',
      location: 'Thamel, Kathmandu',
      distance: '0.8 km',
      vehicle: 'Personal Vehicle',
      specializations: ['First Response', 'Crisis Support', 'Community Safety']
    }
  ],
  'disaster': [
    {
      id: 'g5',
      name: 'Major Nabin Gurung',
      role: 'Disaster Response Officer',
      organization: 'Nepal Army Disaster Management',
      experience: '10 years',
      rating: 4.8,
      responseTime: '6-10 minutes',
      phone: '+977 988-XXXXXXX',
      avatar: 'https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?w=400&h=400&fit=crop',
      badge: 'Military ID',
      location: 'Army Headquarters, Kathmandu',
      distance: '4.2 km',
      vehicle: 'Military Response Vehicle',
      specializations: ['Disaster Relief', 'Search & Rescue', 'Emergency Logistics']
    }
  ],
  'safety': [
    {
      id: 'g6',
      name: 'Officer Sarita Rai',
      role: 'Women Safety Officer',
      organization: 'Nepal Women Safety Commission',
      experience: '9 years',
      rating: 4.6,
      responseTime: '4-8 minutes',
      phone: '+977 989-XXXXXXX',
      avatar: 'https://images.unsplash.com/photo-1494790108755-2616b612b786?w=400&h=400&fit=crop',
      badge: 'Safety Officer ID',
      location: 'Women Safety Center, Kathmandu',
      distance: '1.5 km',
      vehicle: 'Safety Patrol Vehicle',
      specializations: ['Harassment Response', 'Safety Escort', 'Crisis Counseling']
    }
  ]
};

const GuardianAcceptanceScreen = () => {
  const router = useRouter();
  const params = useLocalSearchParams();
  
  // Get params from previous screens
  const emergencyTypeId = (params.type as EmergencyTypeId) || 'medical';
  const subEmergencyId = params.subtype as string || 'general';
  const additionalNotes = params.notes as string || '';
  const userLocation = params.location as string || 'Your Location';
  const userPhone = params.phone as string || '+977 98XXXXXXX';
  
  // State
  const [isAccepted, setIsAccepted] = useState(false);
  const [guardian, setGuardian] = useState<any>(null);
  const [status, setStatus] = useState<'searching' | 'accepted' | 'arrived' | 'completed'>('searching');
  const [estimatedArrival, setEstimatedArrival] = useState(5); // in minutes
  const [elapsedTime, setElapsedTime] = useState(0); // in seconds
  const [guardianDistance, setGuardianDistance] = useState(1.2); // in km
  const [isLoading, setIsLoading] = useState(true);
  const [showMap, setShowMap] = useState(false);
  
  // Animations
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(-100)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  
  // Emergency details
  const emergencyType = getEmergencyTypeById(emergencyTypeId);
  const subEmergency = getSubEmergencyTypeById(emergencyTypeId, subEmergencyId);
  
  useEffect(() => {
    // Simulate searching for guardian
    const searchTimer = setTimeout(() => {
      findGuardian();
    }, 2000);
    
    // Simulate elapsed time
    const timeTimer = setInterval(() => {
      setElapsedTime(prev => prev + 1);
    }, 1000);
    
    // Start pulse animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.2,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();
    
    return () => {
      clearTimeout(searchTimer);
      clearInterval(timeTimer);
    };
  }, []);
  
  useEffect(() => {
    // Update estimated arrival based on distance
    if (guardianDistance > 0) {
      const newArrival = Math.max(1, Math.round(guardianDistance * 3)); // 3 minutes per km
      setEstimatedArrival(newArrival);
    }
  }, [guardianDistance]);
  
  const findGuardian = () => {
    setIsLoading(true);
    
    // Simulate API call to find guardian
    setTimeout(() => {
      const guardians = GUARDIAN_PROFILES[emergencyTypeId] || GUARDIAN_PROFILES.medical;
      const selectedGuardian = guardians[0]; // In real app, select based on availability
      
      setGuardian(selectedGuardian);
      setIsLoading(false);
      
      // Animate guardian card slide in
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
      
      // Simulate guardian acceptance after 3 seconds
      setTimeout(() => {
        setIsAccepted(true);
        setStatus('accepted');
        
        // Start progress animation for arrival
        Animated.timing(progressAnim, {
          toValue: 1,
          duration: 30000, // 30 seconds for demo
          easing: Easing.linear,
          useNativeDriver: false,
        }).start(({ finished }) => {
          if (finished) {
            setStatus('arrived');
          }
        });
        
        // Simulate distance updates
        const distanceInterval = setInterval(() => {
          setGuardianDistance(prev => {
            const newDistance = Math.max(0.1, prev - 0.1);
            if (newDistance <= 0.1) {
              clearInterval(distanceInterval);
              setStatus('arrived');
            }
            return newDistance;
          });
        }, 5000);
      }, 3000);
    }, 1500);
  };
  
  const handleCallGuardian = () => {
    Alert.alert(
      'Call Guardian',
      `Call ${guardian?.name} at ${guardian?.phone}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Call', style: 'default', onPress: () => {
          // In real app, this would initiate a phone call
          console.log('Calling:', guardian?.phone);
        }}
      ]
    );
  };
  
  const handleCancelRequest = () => {
    Alert.alert(
      'Cancel Emergency Request',
      'Are you sure you want to cancel this emergency request?',
      [
        { text: 'No, Continue', style: 'cancel' },
        { text: 'Yes, Cancel', style: 'destructive', onPress: () => {
          router.back();
        }}
      ]
    );
  };
  
  const handleEmergencySOS = () => {
    Alert.alert(
      'Emergency SOS',
      'This will alert emergency services and all nearby guardians. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send SOS', style: 'destructive', onPress: () => {
          // In real app, send SOS
          console.log('SOS sent');
        }}
      ]
    );
  };
  
  const handleBack = () => {
    router.back();
  };
  
  const handleOpenMap = () => {
    setShowMap(true);
  };
  
  const handleCloseMap = () => {
    setShowMap(false);
  };
  
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };
  
  const getStatusIcon = () => {
    switch (status) {
      case 'searching': return 'search';
      case 'accepted': return 'check-circle';
      case 'arrived': return 'location-on';
      default: return 'timer';
    }
  };
  
  const getStatusColor = () => {
    switch (status) {
      case 'searching': return Colors.warning;
      case 'accepted': return Colors.success;
      case 'arrived': return Colors.primary;
      default: return Colors.neutral[500];
    }
  };
  
  const getStatusText = () => {
    switch (status) {
      case 'searching': return 'Searching for guardian...';
      case 'accepted': return 'Guardian accepted your request!';
      case 'arrived': return 'Guardian has arrived!';
      default: return 'In progress';
    }
  };
  
  // HTML for WebView map (mock live tracking)
  const mapHTML = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        body { margin: 0; padding: 0; font-family: Arial, sans-serif; }
        #map { height: 100vh; width: 100vw; }
        .map-overlay {
          position: absolute;
          top: 20px;
          left: 20px;
          background: white;
          padding: 15px;
          border-radius: 10px;
          box-shadow: 0 2px 10px rgba(0,0,0,0.1);
          z-index: 1000;
        }
      </style>
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
      <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    </head>
    <body>
      <div id="map"></div>
      <div class="map-overlay">
        <h3>Live Tracking</h3>
        <p>${guardian?.name} is on the way</p>
        <p>Distance: ${guardianDistance.toFixed(1)} km</p>
        <p>ETA: ${estimatedArrival} min</p>
      </div>
      <script>
        const map = L.map('map').setView([27.7172, 85.3242], 15);
        
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors'
        }).addTo(map);
        
        // User location marker
        const userIcon = L.divIcon({
          className: 'user-marker',
          html: '<div style="background: #EF4444; width: 20px; height: 20px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 10px rgba(239,68,68,0.5);"></div>',
          iconSize: [20, 20],
          iconAnchor: [10, 10]
        });
        
        L.marker([27.7172, 85.3242], { icon: userIcon })
          .addTo(map)
          .bindPopup('Your Location<br>${userLocation}')
          .openPopup();
        
        // Guardian location marker (moving)
        const guardianIcon = L.divIcon({
          className: 'guardian-marker',
          html: '<div style="background: #3B82F6; width: 20px; height: 20px; border-radius: 50%; border: 3px solid white; box-shadow: 0 0 10px rgba(59,130,246,0.5);"></div>',
          iconSize: [20, 20],
          iconAnchor: [10, 10]
        });
        
        const guardianMarker = L.marker([27.7152, 85.3222], { icon: guardianIcon })
          .addTo(map)
          .bindPopup('${guardian?.name}<br>${guardian?.role}');
        
        // Route line
        const route = L.polyline([
          [27.7152, 85.3222],
          [27.7162, 85.3232],
          [27.7172, 85.3242]
        ], {
          color: '#3B82F6',
          weight: 3,
          opacity: 0.7,
          dashArray: '10, 10'
        }).addTo(map);
        
        // Animate guardian movement
        let progress = 0;
        const interval = setInterval(() => {
          progress += 0.01;
          if (progress > 1) {
            clearInterval(interval);
            return;
          }
          
          const lat = 27.7152 + (27.7172 - 27.7152) * progress;
          const lng = 85.3222 + (85.3242 - 85.3222) * progress;
          
          guardianMarker.setLatLng([lat, lng]);
          
          // Update route
          route.setLatLngs([
            [27.7152, 85.3222],
            [lat, lng],
            [27.7172, 85.3242]
          ]);
        }, 100);
      </script>
    </body>
    </html>
  `;
  
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      
      {/* Map View */}
      {showMap && (
        <View style={styles.mapContainer}>
          <WebView
            source={{ html: mapHTML }}
            style={styles.webview}
            javaScriptEnabled={true}
            domStorageEnabled={true}
          />
          <TouchableOpacity style={styles.closeMapButton} onPress={handleCloseMap}>
            <MaterialIcons name="close" size={wp('5%')} color={Colors.textPrimary} />
          </TouchableOpacity>
        </View>
      )}
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={handleBack}>
          <MaterialIcons
            name="arrow-back"
            size={wp('5%')}
            color={Colors.textPrimary}
          />
        </TouchableOpacity>
        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle}>
            {emergencyType?.title} Emergency
          </Text>
          <Text style={styles.headerSubtitle}>
            {subEmergency?.title || 'General Emergency'}
          </Text>
        </View>
        <TouchableOpacity style={styles.sosButton} onPress={handleEmergencySOS}>
          <MaterialIcons
            name="emergency"
            size={wp('5%')}
            color={Colors.accentRed}
          />
        </TouchableOpacity>
      </View>
      
      {/* Status Bar */}
      <View style={styles.statusBar}>
        <View style={styles.statusIndicator}>
          <MaterialIcons
            name={getStatusIcon()}
            size={wp('5%')}
            color={getStatusColor()}
            style={{ marginRight: wp('2%') }}
          />
          <View style={styles.statusTextContainer}>
            <Text style={[styles.statusText, { color: getStatusColor() }]}>
              {getStatusText()}
            </Text>
            <Text style={styles.statusTime}>
              Elapsed: {formatTime(elapsedTime)}
            </Text>
          </View>
        </View>
        
        {/* Progress Bar */}
        {status === 'accepted' && (
          <View style={styles.progressContainer}>
            <View style={styles.progressBackground}>
              <Animated.View 
                style={[
                  styles.progressFill,
                  { 
                    width: progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0%', '100%']
                    })
                  }
                ]} 
              />
            </View>
            <Text style={styles.progressText}>
              {guardianDistance.toFixed(1)} km • {estimatedArrival} min
            </Text>
          </View>
        )}
      </View>
      
      {/* Main Content */}
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Emergency Details Card */}
        <View style={styles.detailsCard}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Emergency Details</Text>
            <View style={[
              styles.emergencyBadge,
              { backgroundColor: emergencyType?.lightColor }
            ]}>
              <MaterialIcons
                name={emergencyType?.icon as any}
                size={wp('4%')}
                color={emergencyType?.color}
              />
              <Text style={[styles.badgeText, { color: emergencyType?.color }]}>
                {emergencyType?.title}
              </Text>
            </View>
          </View>
          
          <View style={styles.detailsGrid}>
            <View style={styles.detailItem}>
              <MaterialIcons name="location-on" size={wp('4%')} color={Colors.neutral[500]} />
              <Text style={styles.detailLabel}>Location</Text>
              <Text style={styles.detailValue} numberOfLines={1}>
                {userLocation}
              </Text>
            </View>
            
            <View style={styles.detailItem}>
              <MaterialIcons name="phone" size={wp('4%')} color={Colors.neutral[500]} />
              <Text style={styles.detailLabel}>Your Phone</Text>
              <Text style={styles.detailValue}>{userPhone}</Text>
            </View>
            
            {additionalNotes && (
              <View style={styles.detailItemFull}>
                <MaterialIcons name="notes" size={wp('4%')} color={Colors.neutral[500]} />
                <Text style={styles.detailLabel}>Additional Notes</Text>
                <Text style={styles.detailValue}>{additionalNotes}</Text>
              </View>
            )}
          </View>
        </View>
        
        {/* Searching Animation */}
        {isLoading && (
          <View style={styles.searchingContainer}>
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <MaterialIcons
                name="search"
                size={wp('15%')}
                color={Colors.neutral[300]}
              />
            </Animated.View>
            <Text style={styles.searchingText}>Finding available guardian...</Text>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        )}
        
        {/* Guardian Card */}
        {guardian && !isLoading && (
          <Animated.View 
            style={[
              styles.guardianCard,
              { transform: [{ translateY: slideAnim }] }
            ]}
          >
            <View style={styles.guardianHeader}>
              <View style={styles.guardianAvatar}>
                <Image
                  source={{ uri: guardian.avatar }}
                  style={styles.avatarImage}
                />
                {isAccepted && (
                  <View style={styles.acceptedBadge}>
                    <MaterialIcons
                      name="check"
                      size={wp('3%')}
                      color={Colors.white}
                    />
                  </View>
                )}
              </View>
              
              <View style={styles.guardianInfo}>
                <View style={styles.guardianNameRow}>
                  <Text style={styles.guardianName}>{guardian.name}</Text>
                  <View style={styles.ratingBadge}>
                    <MaterialIcons name="star" size={wp('3%')} color={Colors.warning} />
                    <Text style={styles.ratingText}>{guardian.rating}</Text>
                  </View>
                </View>
                
                <Text style={styles.guardianRole}>{guardian.role}</Text>
                <Text style={styles.guardianOrganization}>{guardian.organization}</Text>
                
                <View style={styles.guardianBadges}>
                  <View style={styles.officialBadge}>
                    <MaterialIcons name="verified" size={wp('3%')} color={Colors.success} />
                    <Text style={styles.officialBadgeText}>{guardian.badge}</Text>
                  </View>
                </View>
              </View>
            </View>
            
            <View style={styles.guardianDetails}>
              {/* Experience */}
              <View style={styles.detailRow}>
                <MaterialIcons name="work" size={wp('4%')} color={Colors.neutral[500]} />
                <Text style={styles.detailRowLabel}>Experience</Text>
                <Text style={styles.detailRowValue}>{guardian.experience}</Text>
              </View>
              
              {/* Response Time */}
              <View style={styles.detailRow}>
                <MaterialIcons name="timer" size={wp('4%')} color={Colors.neutral[500]} />
                <Text style={styles.detailRowLabel}>Response Time</Text>
                <Text style={styles.detailRowValue}>{guardian.responseTime}</Text>
              </View>
              
              {/* Distance */}
              <View style={styles.detailRow}>
                <MaterialIcons name="airport-shuttle" size={wp('4%')} color={Colors.neutral[500]} />
                <Text style={styles.detailRowLabel}>Distance</Text>
                <Text style={styles.detailRowValue}>{guardianDistance.toFixed(1)} km</Text>
              </View>
              
              {/* Vehicle */}
              <View style={styles.detailRow}>
                <MaterialIcons name="directions-car" size={wp('4%')} color={Colors.neutral[500]} />
                <Text style={styles.detailRowLabel}>Vehicle</Text>
                <Text style={styles.detailRowValue}>{guardian.vehicle}</Text>
              </View>
              
              {/* Specializations */}
              <View style={styles.specializationsContainer}>
                <Text style={styles.specializationsTitle}>Specializations:</Text>
                <View style={styles.specializationsGrid}>
                  {guardian.specializations.map((spec: string, index: number) => (
                    <View key={index} style={styles.specializationChip}>
                      <Text style={styles.specializationText}>{spec}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          </Animated.View>
        )}
        
        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          {isAccepted ? (
            <>
              <TouchableOpacity 
                style={[styles.actionButton, styles.primaryButton]}
                onPress={handleCallGuardian}
              >
                <MaterialIcons name="phone" size={wp('5%')} color={Colors.white} />
                <Text style={styles.primaryButtonText}>Call Guardian</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.actionButton, styles.secondaryButton]}
                onPress={handleOpenMap}
              >
                <MaterialIcons name="map" size={wp('5%')} color={Colors.primary} />
                <Text style={styles.secondaryButtonText}>Live Tracking</Text>
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity 
              style={[styles.actionButton, styles.disabledButton]}
              disabled
            >
              <MaterialIcons name="timer" size={wp('5%')} color={Colors.neutral[400]} />
              <Text style={styles.disabledButtonText}>
                Waiting for guardian acceptance...
              </Text>
            </TouchableOpacity>
          )}
          
          <TouchableOpacity 
            style={[styles.actionButton, styles.dangerButton]}
            onPress={handleCancelRequest}
          >
            <MaterialIcons name="close" size={wp('5%')} color={Colors.accentRed} />
            <Text style={styles.dangerButtonText}>Cancel Request</Text>
          </TouchableOpacity>
        </View>
        
        {/* Emergency Contact Info */}
        <View style={styles.emergencyContactCard}>
          <Text style={styles.emergencyContactTitle}>Emergency Contacts</Text>
          <View style={styles.emergencyContactRow}>
            <MaterialIcons name="phone-in-talk" size={wp('5%')} color={Colors.accentRed} />
            <View style={styles.emergencyContactInfo}>
              <Text style={styles.emergencyContactName}>
                {emergencyType?.title} Emergency Number
              </Text>
              <Text style={styles.emergencyContactNumber}>
                {getEmergencyNumber(emergencyTypeId)}
              </Text>
            </View>
            <TouchableOpacity style={styles.callButton}>
              <MaterialIcons name="call" size={wp('4%')} color={Colors.white} />
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.backgroundLight,
  },
  mapContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 100,
  },
  webview: {
    flex: 1,
  },
  closeMapButton: {
    position: 'absolute',
    top: hp('2%'),
    right: wp('4%'),
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    backgroundColor: Colors.surfaceLight,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 101,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('2%'),
    backgroundColor: Colors.surfaceLight,
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[200],
  },
  backButton: {
    width: wp('8%'),
    height: wp('8%'),
    borderRadius: wp('4%'),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.neutral[100],
    marginRight: wp('3%'),
  },
  headerTitleContainer: {
    flex: 1,
  },
  headerTitle: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  headerSubtitle: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    marginTop: hp('0.3%'),
  },
  sosButton: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accentRed + '20',
  },
  statusBar: {
    paddingHorizontal: wp('4%'),
    paddingVertical: hp('1.5%'),
    backgroundColor: Colors.neutral[50],
    borderBottomWidth: 1,
    borderBottomColor: Colors.neutral[200],
  },
  statusIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('1%'),
  },
  statusTextContainer: {
    flex: 1,
  },
  statusText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    marginBottom: hp('0.3%'),
  },
  statusTime: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
  },
  progressContainer: {
    marginTop: hp('1%'),
  },
  progressBackground: {
    height: hp('0.8%'),
    backgroundColor: Colors.neutral[200],
    borderRadius: wp('0.4%'),
    overflow: 'hidden',
    marginBottom: hp('0.5%'),
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: wp('0.4%'),
  },
  progressText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_500Medium',
    color: Colors.neutral[600],
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: wp('4%'),
    paddingBottom: hp('4%'),
  },
  detailsCard: {
    backgroundColor: Colors.white,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginTop: hp('2%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: hp('2%'),
  },
  cardTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
  },
  emergencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('0.8%'),
    borderRadius: wp('2%'),
    gap: wp('1.5%'),
  },
  badgeText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_600SemiBold',
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  detailItem: {
    width: '48%',
    marginBottom: hp('2%'),
  },
  detailItemFull: {
    width: '100%',
    marginBottom: hp('2%'),
  },
  detailLabel: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[500],
    marginTop: hp('0.5%'),
    marginBottom: hp('0.3%'),
  },
  detailValue: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.textPrimary,
  },
  searchingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: hp('10%'),
  },
  searchingText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.neutral[600],
    marginTop: hp('2%'),
    marginBottom: hp('2%'),
    textAlign: 'center',
  },
  guardianCard: {
    backgroundColor: Colors.white,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginTop: hp('2%'),
    borderWidth: 2,
    borderColor: Colors.primary,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
  },
  guardianHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('2%'),
  },
  guardianAvatar: {
    position: 'relative',
    marginRight: wp('4%'),
  },
  avatarImage: {
    width: wp('20%'),
    height: wp('20%'),
    borderRadius: wp('10%'),
    borderWidth: 3,
    borderColor: Colors.primary,
  },
  acceptedBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: wp('6%'),
    height: wp('6%'),
    borderRadius: wp('3%'),
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
  },
  guardianInfo: {
    flex: 1,
  },
  guardianNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: hp('0.5%'),
  },
  guardianName: {
    fontSize: wp('4.5%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    flex: 1,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.warning + '20',
    paddingHorizontal: wp('2%'),
    paddingVertical: hp('0.3%'),
    borderRadius: wp('2%'),
    gap: wp('1%'),
  },
  ratingText: {
    fontSize: wp('3%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.warning,
  },
  guardianRole: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.primary,
    marginBottom: hp('0.3%'),
  },
  guardianOrganization: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[600],
    marginBottom: hp('1%'),
  },
  guardianBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: wp('2%'),
  },
  officialBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.success + '20',
    paddingHorizontal: wp('2%'),
    paddingVertical: hp('0.3%'),
    borderRadius: wp('2%'),
    gap: wp('1%'),
  },
  officialBadgeText: {
    fontSize: wp('2.5%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.success,
  },
  guardianDetails: {
    borderTopWidth: 1,
    borderTopColor: Colors.neutral[200],
    paddingTop: hp('2%'),
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: hp('1.5%'),
  },
  detailRowLabel: {
    fontSize: wp('3.2%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[600],
    marginLeft: wp('3%'),
    marginRight: wp('2%'),
    flex: 1,
  },
  detailRowValue: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.textPrimary,
  },
  specializationsContainer: {
    marginTop: hp('2%'),
  },
  specializationsTitle: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.textPrimary,
    marginBottom: hp('1%'),
  },
  specializationsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: wp('2%'),
  },
  specializationChip: {
    backgroundColor: Colors.neutral[100],
    paddingHorizontal: wp('3%'),
    paddingVertical: hp('0.5%'),
    borderRadius: wp('2%'),
  },
  specializationText: {
    fontSize: wp('2.8%'),
    fontFamily: 'PublicSans_400Regular',
    color: Colors.neutral[600],
  },
  actionsContainer: {
    marginTop: hp('3%'),
    gap: wp('3%'),
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: hp('2%'),
    paddingHorizontal: wp('4%'),
    borderRadius: wp('3%'),
    gap: wp('3%'),
  },
  primaryButton: {
    backgroundColor: Colors.primary,
  },
  primaryButtonText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.white,
  },
  secondaryButton: {
    backgroundColor: Colors.primary + '10',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  secondaryButtonText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.primary,
  },
  disabledButton: {
    backgroundColor: Colors.neutral[200],
  },
  disabledButtonText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.neutral[600],
    textAlign: 'center',
  },
  dangerButton: {
    backgroundColor: Colors.accentRed + '10',
    borderWidth: 1,
    borderColor: Colors.accentRed,
  },
  dangerButtonText: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.accentRed,
  },
  emergencyContactCard: {
    backgroundColor: Colors.white,
    borderRadius: wp('4%'),
    padding: wp('4%'),
    marginTop: hp('3%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  emergencyContactTitle: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.textPrimary,
    marginBottom: hp('2%'),
  },
  emergencyContactRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emergencyContactInfo: {
    flex: 1,
    marginLeft: wp('3%'),
  },
  emergencyContactName: {
    fontSize: wp('3.5%'),
    fontFamily: 'PublicSans_600SemiBold',
    color: Colors.textPrimary,
    marginBottom: hp('0.3%'),
  },
  emergencyContactNumber: {
    fontSize: wp('4%'),
    fontFamily: 'PublicSans_700Bold',
    color: Colors.accentRed,
  },
  callButton: {
    width: wp('10%'),
    height: wp('10%'),
    borderRadius: wp('5%'),
    backgroundColor: Colors.accentRed,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default GuardianAcceptanceScreen;