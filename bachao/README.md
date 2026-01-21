# Bachau Mobile App
The official mobile application for the Bachau Emergency Governance System, built with Flutter.
## 📱 Features
- **Emergency Reporting**: Quick SOS/Incident reporting.
- **Offline Mode**: Works without internet connectivity.
- **Real-time Updates**: WebSocket integration for live status.
## 🛠 Prerequisites
- **Flutter SDK**: Stable channel (check `pubspec.yaml` for environment version).
- **Dart SDK**: Compatible with Flutter version.
- **Android Studio** (for Android dev) / **Xcode** (for iOS dev, macOS only).
- **CocoaPods** (for iOS dependencies).
## 🚀 Getting Started
1.  **Clone the repository:**
    ```bash
    git clone git@github.com:PRAZPC/bachao.git
    cd bachao/bachao
    ```
2.  **Install dependencies:**
    ```bash
    flutter pub get
    ```
3.  **Run the app:**
    ```bash
    # For Android
    flutter run -d android
    # For iOS (macOS only)
    cd ios && pod install && cd ..
    flutter run -d ios
    ```
## 📂 Project Structure
\`\`\`
lib/
├── main.dart           # Entry point
├── src/                # Source code (suggested structure if not already present)
│   ├── features/       # Feature-based modules
│   ├── core/           # Core utilities, theme, constants
│   ├── widgets/        # Shared widgets
│   └── ...
test/                   # Unit and Widget tests
android/                # Android native project
ios/                    # iOS native project
\`\`\`
## 🔧 Useful Commands
| Command | Description |
| ------- | ----------- |
| `flutter run` | Run the app in debug mode |
| `flutter build apk` | Build Android APK |
| `flutter build ios` | Build iOS archive |
| `flutter test` | Run tests |
| `flutter clean` | Clean build artifacts |
## 🤝 Contribution
1.  Create a feature branch (`git checkout -b feature/amazing-feature`).
2.  Commit your changes.
3.  Push to the branch.
4.  Open a Pull Request.