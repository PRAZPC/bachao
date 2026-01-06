// components/SearchBar.tsx
import React, { useState } from 'react';
import {
  View,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import {
  widthPercentageToDP as wp,
  heightPercentageToDP as hp,
} from 'react-native-responsive-screen';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Colors } from '../app/config/colors';

interface SearchBarProps {
  placeholder?: string;
  value?: string;
  onChangeText?: (text: string) => void;
  onClear?: () => void;
  style?: any;
}

const SearchBar: React.FC<SearchBarProps> = ({
  placeholder = 'Search emergency types...',
  value = '',
  onChangeText,
  onClear,
  style,
}) => {
  const [isFocused, setIsFocused] = useState(false);

  const handleClear = () => {
    onChangeText?.('');
    onClear?.();
  };

  return (
    <View style={[styles.container, isFocused && styles.containerFocused, style]}>
      <View style={styles.searchIconContainer}>
        <MaterialIcons
          name="search"
          size={wp('4.5%')}
          color={Colors.neutral[500]}
        />
      </View>
      
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor={Colors.neutral[500]}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        clearButtonMode="never"
        autoCorrect={false}
        autoCapitalize="none"
      />
      
      {value.length > 0 && (
        <TouchableOpacity
          style={styles.clearButton}
          onPress={handleClear}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <MaterialIcons
            name="close"
            size={wp('4%')}
            color={Colors.neutral[400]}
          />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceLight,
    borderRadius: wp('3%'),
    borderWidth: 1,
    borderColor: Colors.neutral[200],
    paddingHorizontal: wp('3%'),
    height: hp('5.5%'),
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  containerFocused: {
    borderColor: Colors.accentRed,
    shadowColor: Colors.accentRed,
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  searchIconContainer: {
    marginRight: wp('2.5%'),
  },
  input: {
    flex: 1,
    fontFamily: 'PublicSans_500Medium',
    fontSize: wp('3.8%'),
    color: Colors.textPrimary,
    paddingVertical: 0,
    ...Platform.select({
      ios: {
        lineHeight: wp('4%'),
      },
    }),
  },
  clearButton: {
    padding: wp('0.5%'),
    marginLeft: wp('1%'),
  },
});

export default SearchBar;