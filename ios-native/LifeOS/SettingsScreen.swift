import SwiftUI
import UniformTypeIdentifiers

struct SettingsScreen: View {
    @ObservedObject var store: LifeStore
    @ObservedObject var health: HealthReader
    @Binding var language: String
    @Binding var source: Origin
    @Binding var healthAllowed: Bool
    @Binding var autoRefresh: Bool
    @State private var importing = false
    @State private var restoreMode = false
    @State private var pendingBackup: Data?
    @State private var exporting = false
    @State private var backup: BackupFile?
    @State private var clearOrigin: Origin?
    @State private var message: String?
    @State private var importingBusy = false

    var body: some View {
        List {
            Section("Appearance") {
                Picker("Language", selection: $language) {
                    Text("English").tag("en")
                    Text("العربية").tag("ar")
                }.accessibilityIdentifier("languagePicker")
            }
            Section("Apple Health") {
                Label(LocalizedStringKey(health.state), systemImage: "heart.text.square")
                if health.available {
                    Button(healthAllowed ? "Refresh Apple Health" : "Connect Apple Health") {
                        Task {
                            if await health.refresh(into: store, ask: !healthAllowed) {
                                healthAllowed = true
                                source = .health
                            }
                        }
                    }.disabled(health.busy || store.locked)
                    Toggle("Refresh when opening LifeOS", isOn: $autoRefresh).disabled(!healthAllowed)
                    if health.busy { ProgressView() }
                } else {
                    Text("This build can import a Health export without HealthKit access.").font(.caption).foregroundStyle(.secondary)
                }
                if let date = store.data.lastHealthRefresh {
                    Text(date, format: .dateTime.day().month().year().hour().minute()).font(.caption)
                }
                Text("Read-only access. Native refresh covers up to 365 days of workouts, weight and resting pulse, and 30 days of sleep and steps.").font(.caption).foregroundStyle(.secondary)
                Button("Import Apple Health XML") { restoreMode = false; importing = true }.disabled(importingBusy || store.locked)
                if let date = store.data.lastExportImport {
                    Text(date, format: .dateTime.day().month().year().hour().minute()).font(.caption)
                }
                if importingBusy { ProgressView() }
                Button("Clear Apple Health snapshot", role: .destructive) { clearOrigin = .health }.disabled(store.locked)
                Button("Clear Health export", role: .destructive) { clearOrigin = .export }.disabled(store.locked)
            }
            Section("Private data") {
                StorageBanner(store: store)
                Button("Export private backup") {
                    do { backup = BackupFile(bytes: try store.backup()); exporting = true }
                    catch { message = "Unable to export backup." }
                }.disabled(store.locked)
                Button("Restore from backup") { restoreMode = true; importing = true }.disabled(importingBusy)
                Text("Private, on-device storage. No account, server, advertising or subscription. Keep exported backups private.").font(.caption).foregroundStyle(.secondary)
                Text("Keep the same app identifier and Apple account when renewing the free signature. Do not delete the app before making a backup.").font(.caption).foregroundStyle(.secondary)
                Button("Delete manual records", role: .destructive) { clearOrigin = .manual }.disabled(store.locked)
            }
            Section("About LifeOS") {
                Text("LifeOS • 1.0").font(.headline)
                Text("For personal fitness tracking, not medical advice or diagnosis.").font(.caption).foregroundStyle(.secondary)
            }
        }.navigationTitle("Settings")
            .fileImporter(isPresented: $importing, allowedContentTypes: restoreMode ? [.json] : [.xml]) { result in
                let mode = restoreMode
                switch result {
                case .success(let url): Task { await load(url, restoring: mode) }
                case .failure: message = "Unable to open file."
                }
            }
            .fileExporter(isPresented: $exporting, document: backup, contentType: .json, defaultFilename: "LifeOS-private-backup") {
                if case .failure = $0 { message = "Unable to export backup." }
                backup = nil
            }
            .confirmationDialog("Replace all local data with this backup?", isPresented: Binding(get: { pendingBackup != nil }, set: { if !$0 { pendingBackup = nil } })) {
                Button("Restore", role: .destructive) {
                    if let bytes = pendingBackup {
                        do { try store.restore(bytes); message = "Backup restored." }
                        catch { message = "Backup is invalid. Existing data retained." }
                    }
                    pendingBackup = nil
                }
            }
            .confirmationDialog("Delete these records permanently?", isPresented: Binding(get: { clearOrigin != nil }, set: { if !$0 { clearOrigin = nil } })) {
                Button("Delete", role: .destructive) {
                    if let origin = clearOrigin {
                        do {
                            if origin == .health { healthAllowed = false; autoRefresh = false }
                            try store.clear(origin)
                            message = "Records deleted."
                        } catch { message = "Unable to save changes." }
                    }
                    clearOrigin = nil
                }
            }
            .alert(LocalizedStringKey(message ?? ""), isPresented: Binding(get: { message != nil }, set: { if !$0 { message = nil } })) {
                Button("OK", role: .cancel) { message = nil }
            }
    }
    private func load(_ url: URL, restoring: Bool) async {
        importingBusy = true
        defer { importingBusy = false }
        let accessed = url.startAccessingSecurityScopedResource()
        defer { if accessed { url.stopAccessingSecurityScopedResource() } }
        do {
            let info = try url.resourceValues(forKeys: [.fileSizeKey])
            guard let length = info.fileSize, length <= 100 * 1024 * 1024 else { throw LifeError.tooLarge }
            let bytes = try Data(contentsOf: url, options: .mappedIfSafe)
            guard bytes.count <= 100 * 1024 * 1024 else { throw LifeError.tooLarge }
            if restoring {
                _ = try LifeStore.decode(bytes)
                pendingBackup = bytes
            } else {
                let batch = try await Task.detached(priority: .userInitiated) { try HealthExport.parse(bytes) }.value
                try store.replaceImport(batch, from: .export)
                source = .export
                message = "Health export imported."
            }
        } catch { message = "The file is invalid, too large, or has no supported data." }
    }
}
