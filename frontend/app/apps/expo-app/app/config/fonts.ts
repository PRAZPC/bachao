import * as Font from 'expo-font';

export const loadFonts = async () => {
  await Font.loadAsync({
    BricolageGrotesque_700Bold: require('../../assets/fonts/entry/BricolageGrotesque_700Bold.ttf'),
    BricolageGrotesque_800ExtraBold: require('../../assets/fonts/entry/BricolageGrotesque_800ExtraBold.ttf'),
    Figtree_400Regular: require('../../assets/fonts/entry/Figtree_400Regular.ttf'),
    Figtree_600SemiBold: require('../../assets/fonts/entry/Figtree_600SemiBold.ttf'),
    Figtree_700Bold: require('../../assets/fonts/entry/Figtree_700Bold.ttf'),
    BricolageGrotesque_AuthBrand: require('../../assets/fonts/entry/BricolageGrotesque-AuthBrand.ttf'),
    BricolageGrotesque_SignInTitle: require('../../assets/fonts/entry/BricolageGrotesque-SignInTitle.ttf'),
    BricolageGrotesque_VerifyTitle: require('../../assets/fonts/entry/BricolageGrotesque-VerifyTitle.ttf'),
    BricolageGrotesque_VerifyHeader: require('../../assets/fonts/entry/BricolageGrotesque-VerifyHeader.ttf'),
    BricolageGrotesque_VerificationDigits: require('../../assets/fonts/entry/BricolageGrotesque-VerificationDigits.ttf'),
    PublicSans_300Light: require('../../assets/fonts/PublicSans-Light.ttf'),
    PublicSans_400Regular: require('../../assets/fonts/PublicSans-Regular.ttf'),
    PublicSans_500Medium: require('../../assets/fonts/PublicSans-Medium.ttf'),
    PublicSans_600SemiBold: require('../../assets/fonts/PublicSans-SemiBold.ttf'),
    PublicSans_700Bold: require('../../assets/fonts/PublicSans-Bold.ttf'),
    PublicSans_800ExtraBold: require('../../assets/fonts/PublicSans-ExtraBold.ttf'),
    PublicSans_900Black: require('../../assets/fonts/PublicSans-Black.ttf'),
    PublicSans_300Light_Italic: require('../../assets/fonts/PublicSans-LightItalic.ttf'),
    PublicSans_400Regular_Italic: require('../../assets/fonts/PublicSans-Italic.ttf'),
    PublicSans_500Medium_Italic: require('../../assets/fonts/PublicSans-MediumItalic.ttf'),
    PublicSans_600SemiBold_Italic: require('../../assets/fonts/PublicSans-SemiBoldItalic.ttf'),
    PublicSans_700Bold_Italic: require('../../assets/fonts/PublicSans-BoldItalic.ttf'),
    PublicSans_800ExtraBold_Italic: require('../../assets/fonts/PublicSans-ExtraBoldItalic.ttf'),
    PublicSans_900Black_Italic: require('../../assets/fonts/PublicSans-BlackItalic.ttf'),
    NotoSans_400Regular: require('../../assets/fonts/NotoSans-Regular.ttf'),
    NotoSans_500Medium: require('../../assets/fonts/NotoSans-Medium.ttf'),
    NotoSans_700Bold: require('../../assets/fonts/NotoSans-Bold.ttf'),
  });
};
