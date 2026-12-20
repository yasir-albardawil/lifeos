import SwiftUI
import UIKit

@main
struct LifeOSApp: App {
    @StateObject private var store = LifeStore()
    @StateObject private var health = HealthReader()
    @AppStorage("lifeos.language") private var language = "en"
    @AppStorage("lifeos.source") private var source = Origin.manual
    @AppStorage("lifeos.healthAllowed") private var healthAllowed = false
    @AppStorage("lifeos.autoRefresh") private var autoRefresh = true
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            TabView {
                NavigationStack { Dashboard(store: store, source: $source) }
                    .tabItem { Label("Today", systemImage: "chart.bar.xaxis") }
                NavigationStack { ActivityScreen(store: store, source: $source) }
                    .tabItem { Label("Activity", systemImage: "figure.walk") }
                NavigationStack { BodyScreen(store: store, source: $source) }
                    .tabItem { Label("Body", systemImage: "heart.text.square") }
                NavigationStack { GoalScreen(store: store, source: $source) }
                    .tabItem { Label("Goals", systemImage: "target") }
                NavigationStack {
                    SettingsScreen(store: store, health: health, language: $language, source: $source,
                                   healthAllowed: $healthAllowed, autoRefresh: $autoRefresh)
                }.tabItem { Label("Settings", systemImage: "gearshape") }
            }
            .tint(Palette.accent)
            .environment(\.locale, Locale(identifier: language))
            .environment(\.layoutDirection, language == "ar" ? .rightToLeft : .leftToRight)
            .task { await refreshIfNeeded() }
            .onChange(of: phase) { _, value in
                if value == .active { Task { await refreshIfNeeded() } }
            }
        }
    }
    private func refreshIfNeeded() async {
        if healthAllowed && autoRefresh && health.available {
            _ = await health.refresh(into: store, ask: false)
        }
    }
}

enum Palette {
    static let accent = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? UIColor(red: 0.72, green: 0.89, blue: 0.57, alpha: 1)
            : UIColor(red: 0.19, green: 0.39, blue: 0.26, alpha: 1)
    })
    static let deep = Color(red: 0.11, green: 0.25, blue: 0.18)
    static let lime = Color(red: 0.83, green: 0.96, blue: 0.63)
    static let background = Color(uiColor: .systemGroupedBackground)
    static let surface = Color(uiColor: .secondarySystemGroupedBackground)
}

struct Panel<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 22))
    }
}
struct SourcePicker: View {
    @Binding var source: Origin
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Picker("Data source", selection: $source) {
                ForEach(Origin.allCases) { origin in
                    Text(LocalizedStringKey(origin.label)).tag(origin)
                }
            }
            .pickerStyle(.segmented)
            Text("Sources are separate to avoid counting an activity twice.")
                .font(.caption2).foregroundStyle(.secondary)
        }
        .accessibilityIdentifier("sourcePicker")
    }
}
struct MetricTile: View {
    let title: LocalizedStringKey
    let value: String
    let unit: LocalizedStringKey
    let symbol: String
    var body: some View {
        Panel {
            Image(systemName: symbol).font(.title3).foregroundStyle(Palette.accent)
                .padding(8).background(Palette.accent.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
            Text(title).font(.caption.weight(.medium)).foregroundStyle(.secondary)
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(value).font(.system(.title2, design: .rounded).weight(.bold)).monospacedDigit()
                Text(unit).font(.caption).foregroundStyle(.secondary)
            }.lineLimit(1).minimumScaleFactor(0.62)
        }.accessibilityElement(children: .combine)
    }
}
struct EmptyPanel: View {
    let title: LocalizedStringKey
    let detail: LocalizedStringKey
    var body: some View {
        Panel {
            Image(systemName: "chart.bar").font(.title2).foregroundStyle(.secondary)
            Text(title).font(.headline)
            Text(detail).font(.subheadline).foregroundStyle(.secondary)
        }
    }
}
struct StorageBanner: View {
    @ObservedObject var store: LifeStore
    var body: some View {
        if store.locked {
            Label("Local storage could not be opened. Restore a backup before editing.", systemImage: "exclamationmark.triangle")
                .font(.footnote).foregroundStyle(.red).padding()
        }
    }
}
func formatted(_ value: Double?, digits: Int = 1) -> String {
    guard let value else { return "—" }
    return value.formatted(.number.precision(.fractionLength(0...digits)))
}
func parseNumber(_ input: String) -> Double? {
    let normalized = input.trimmingCharacters(in: .whitespacesAndNewlines).map { character -> String in
        if let digit = character.wholeNumberValue, (0...9).contains(digit) { return String(digit) }
        if character == "٫" || character == "," { return "." }
        return String(character)
    }.joined()
    guard !normalized.isEmpty, normalized.allSatisfy({ $0.isASCII && ($0.isNumber || $0 == ".") }),
          let result = Double(normalized), result.isFinite else { return nil }
    return result
}
func editText(_ number: Double?) -> String { number.map { String($0) } ?? "" }
