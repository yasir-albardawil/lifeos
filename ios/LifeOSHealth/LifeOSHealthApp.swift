import SwiftUI
import UIKit

final class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        HealthSync.shared.restore()
        return true
    }
}

@main
struct LifeOSHealthApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @StateObject private var sync = HealthSync.shared
    @Environment(\.scenePhase) private var phase
    @State private var url = ""
    @State private var token = ""

    var body: some Scene {
        WindowGroup {
            NavigationStack {
                Form {
                    Section("Apple Health") {
                        Label(LocalizedStringKey(sync.status), systemImage: "heart.text.square")
                        Text("Read-only access to workouts, weight and heart rate. Records go only to your LifeOS server.")
                            .font(.footnote)
                    }
                    if !sync.connected {
                        Section("Private server") {
                            TextField("https://lifeos.example.com", text: $url)
                                .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                            SecureField("Sync token", text: $token)
                                .textInputAutocapitalization(.never).autocorrectionDisabled()
                            Button("Connect Apple Health") {
                                Task { await sync.connect(server: url, token: token); token = "" }
                            }.disabled(sync.busy || url.isEmpty || token.isEmpty)
                        }
                    } else {
                        Section {
                            Button("Sync now") { Task { await sync.syncNow() } }.disabled(sync.busy)
                            Button("Disconnect", role: .destructive) {
                                Task { await sync.disconnect() }
                            }.disabled(sync.busy)
                            Text("Disconnect stops uploads. Remove previously uploaded records in the web dashboard.")
                                .font(.footnote)
                        }
                    }
                    if sync.busy { ProgressView() }
                }
                .navigationTitle("LifeOS Health")
                .tint(Color(red: 0.18, green: 0.36, blue: 0.23))
            }
            .task { await sync.syncNow() }
            .onChange(of: phase) { _, value in
                if value == .active { Task { if !sync.connected { sync.restore() }; await sync.syncNow() } }
            }
        }
    }
}
