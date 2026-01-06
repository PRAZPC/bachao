/**
 * Photo Upload Component - Step 3 of Registration
 * Handles user photo and citizenship document uploads
 */

import React, { useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ActivityIndicator,
    ScrollView,
    Image,
    Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { UserService } from '../../../services/api';
import type { RegisterStep3Response } from '../../../services/api/types';

interface PhotoUploadProps {
    sessionId: string;
    onSuccess: (response: RegisterStep3Response) => void;
    onBack: () => void;
}

interface ImageData {
    uri: string;
    name: string;
    type: string;
}

export const PhotoUpload: React.FC<PhotoUploadProps> = ({ sessionId, onSuccess, onBack }) => {
    const [userPhoto, setUserPhoto] = useState<ImageData | null>(null);
    const [citizenshipFront, setCitizenshipFront] = useState<ImageData | null>(null);
    const [citizenshipBack, setCitizenshipBack] = useState<ImageData | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const pickImage = async (type: 'user' | 'front' | 'back') => {
        try {
            // Request permissions
            const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

            if (!permissionResult.granted) {
                Alert.alert('Permission required', 'Please allow access to your photos to continue');
                return;
            }

            // Pick image
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                allowsEditing: true,
                aspect: type === 'user' ? [1, 1] : [4, 3],
                quality: 0.8,
            });

            if (!result.canceled && result.assets[0]) {
                const asset = result.assets[0];
                const imageData: ImageData = {
                    uri: asset.uri,
                    name: `${type}_${Date.now()}.jpg`,
                    type: 'image/jpeg',
                };

                if (type === 'user') {
                    setUserPhoto(imageData);
                } else if (type === 'front') {
                    setCitizenshipFront(imageData);
                } else {
                    setCitizenshipBack(imageData);
                }

                setError(null);
            }
        } catch (err) {
            console.error('Error picking image:', err);
            Alert.alert('Error', 'Failed to pick image. Please try again.');
        }
    };

    const handleComplete = async () => {
        // Validation
        if (!userPhoto) {
            setError('Please upload your photo');
            return;
        }

        if (!citizenshipFront) {
            setError('Please upload citizenship front photo');
            return;
        }

        if (!citizenshipBack) {
            setError('Please upload citizenship back photo');
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const response = await UserService.registerStep3(
                sessionId,
                userPhoto,
                citizenshipFront,
                citizenshipBack
            );

            // Success - registration complete
            onSuccess(response);
        } catch (err: any) {
            setError(err.message || 'Failed to complete registration. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ScrollView style={styles.container}>
            <Text style={styles.title}>Upload Photos</Text>
            <Text style={styles.subtitle}>We need to verify your identity</Text>

            {error && (
                <View style={styles.errorContainer}>
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            )}

            {/* User Photo */}
            <View style={styles.uploadSection}>
                <Text style={styles.uploadLabel}>Your Photo *</Text>
                <Text style={styles.uploadHint}>Clear photo of your face</Text>

                {userPhoto ? (
                    <View>
                        <Image source={{ uri: userPhoto.uri }} style={styles.previewImage} />
                        <TouchableOpacity
                            style={styles.changeButton}
                            onPress={() => pickImage('user')}
                            disabled={loading}
                        >
                            <Text style={styles.changeButtonText}>Change Photo</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <TouchableOpacity
                        style={styles.uploadButton}
                        onPress={() => pickImage('user')}
                        disabled={loading}
                    >
                        <Text style={styles.uploadButtonText}>📷 Upload Photo</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Citizenship Front */}
            <View style={styles.uploadSection}>
                <Text style={styles.uploadLabel}>Citizenship - Front *</Text>
                <Text style={styles.uploadHint}>Front side of your citizenship card</Text>

                {citizenshipFront ? (
                    <View>
                        <Image source={{ uri: citizenshipFront.uri }} style={styles.previewDocument} />
                        <TouchableOpacity
                            style={styles.changeButton}
                            onPress={() => pickImage('front')}
                            disabled={loading}
                        >
                            <Text style={styles.changeButtonText}>Change Photo</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <TouchableOpacity
                        style={styles.uploadButton}
                        onPress={() => pickImage('front')}
                        disabled={loading}
                    >
                        <Text style={styles.uploadButtonText}>📄 Upload Front</Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Citizenship Back */}
            <View style={styles.uploadSection}>
                <Text style={styles.uploadLabel}>Citizenship - Back *</Text>
                <Text style={styles.uploadHint}>Back side of your citizenship card</Text>

                {citizenshipBack ? (
                    <View>
                        <Image source={{ uri: citizenshipBack.uri }} style={styles.previewDocument} />
                        <TouchableOpacity
                            style={styles.changeButton}
                            onPress={() => pickImage('back')}
                            disabled={loading}
                        >
                            <Text style={styles.changeButtonText}>Change Photo</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <TouchableOpacity
                        style={styles.uploadButton}
                        onPress={() => pickImage('back')}
                        disabled={loading}
                    >
                        <Text style={styles.uploadButtonText}>📄 Upload Back</Text>
                    </TouchableOpacity>
                )}
            </View>

            <View style={styles.buttonContainer}>
                <TouchableOpacity
                    style={[styles.buttonSecondary, loading && styles.buttonDisabled]}
                    onPress={onBack}
                    disabled={loading}
                >
                    <Text style={styles.buttonSecondaryText}>Back</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.button, loading && styles.buttonDisabled]}
                    onPress={handleComplete}
                    disabled={loading}
                >
                    {loading ? (
                        <ActivityIndicator color="#fff" />
                    ) : (
                        <Text style={styles.buttonText}>Complete Registration</Text>
                    )}
                </TouchableOpacity>
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        padding: 20,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 8,
        color: '#1a1a1a',
    },
    subtitle: {
        fontSize: 14,
        color: '#666',
        marginBottom: 24,
    },
    uploadSection: {
        marginBottom: 24,
    },
    uploadLabel: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 4,
        color: '#333',
    },
    uploadHint: {
        fontSize: 12,
        color: '#999',
        marginBottom: 12,
    },
    uploadButton: {
        borderWidth: 2,
        borderColor: '#007AFF',
        borderStyle: 'dashed',
        borderRadius: 8,
        padding: 32,
        alignItems: 'center',
        backgroundColor: '#f8f9fa',
    },
    uploadButtonText: {
        color: '#007AFF',
        fontSize: 16,
        fontWeight: '600',
    },
    previewImage: {
        width: 200,
        height: 200,
        borderRadius: 100,
        alignSelf: 'center',
        marginBottom: 12,
    },
    previewDocument: {
        width: '100%',
        height: 200,
        borderRadius: 8,
        marginBottom: 12,
    },
    changeButton: {
        backgroundColor: '#f0f0f0',
        padding: 12,
        borderRadius: 8,
        alignItems: 'center',
    },
    changeButtonText: {
        color: '#333',
        fontSize: 14,
        fontWeight: '600',
    },
    buttonContainer: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 8,
        marginBottom: 40,
    },
    button: {
        flex: 1,
        backgroundColor: '#28a745',
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
    },
    buttonSecondary: {
        flex: 1,
        backgroundColor: '#f0f0f0',
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
    },
    buttonDisabled: {
        backgroundColor: '#ccc',
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    buttonSecondaryText: {
        color: '#333',
        fontSize: 16,
        fontWeight: '600',
    },
    errorContainer: {
        backgroundColor: '#fee',
        padding: 12,
        borderRadius: 8,
        marginBottom: 16,
    },
    errorText: {
        color: '#c33',
        fontSize: 14,
    },
});

export default PhotoUpload;
