import Foundation
import Combine
import SwiftUI
import UniformTypeIdentifiers

enum LifeError: LocalizedError {
    case invalid, readOnly, noRecords, tooLarge, unavailable
    var errorDescription: String? {
        switch self {
        case .invalid: return "Invalid or unsupported data."
        case .readOnly: return "Local storage could not be opened. Restore a backup before editing."
        case .noRecords: return "No supported records were found."
        case .tooLarge: return "The selected file is too large."
        case .unavailable: return "Apple Health is not available in this build or on this device."
        }
    }
}

@MainActor
final class LifeStore: ObservableObject {
    @Published private(set) var data = LifeData()
    @Published private(set) var locked = false
    private let file: URL
    private let manager = FileManager.default
    static func defaultURL() -> URL {
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("--lifeos-ui-test") {
            return FileManager.default.temporaryDirectory.appendingPathComponent("LifeOSUITest-\(UUID().uuidString)/store.json")
        }
        #endif
        let directory = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return directory.appendingPathComponent("LifeOS/store.json")
    }
    init(file: URL? = nil) {
        self.file = file ?? Self.defaultURL()
        if manager.fileExists(atPath: self.file.path) {
            do { data = try Self.decode(Data(contentsOf: self.file)) }
            catch { locked = true }
        }
    }
    static func decode(_ bytes: Data) throws -> LifeData {
        let candidate = try JSONDecoder().decode(LifeData.self, from: bytes)
        guard candidate.isValid else { throw LifeError.invalid }
        return candidate
    }
    static func encode(_ data: LifeData) throws -> Data {
        guard data.isValid else { throw LifeError.invalid }
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try encoder.encode(data)
    }
    private func persist(_ candidate: LifeData, restore: Bool = false) throws {
        guard !locked || restore else { throw LifeError.readOnly }
        let bytes = try Self.encode(candidate)
        var dir = file.deletingLastPathComponent()
        try manager.createDirectory(at: dir, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try dir.setResourceValues(values)
        try bytes.write(to: file, options: [.atomic, .completeFileProtection])
        data = candidate
        locked = false
    }
    func workouts(_ origin: Origin) -> [Workout] {
        data.activities.filter { $0.origin == origin }.sorted { $0.date > $1.date }
    }
    func readings(_ origin: Origin) -> [Reading] {
        data.readings.filter { $0.origin == origin }.sorted { $0.date > $1.date }
    }
    func saveWorkout(_ row: Workout) throws {
        guard row.origin == .manual, row.isValid else { throw LifeError.invalid }
        var next = data
        next.activities.removeAll { $0.id == row.id && $0.origin == .manual }
        next.activities.append(row)
        try persist(next)
    }
    func saveReading(_ row: Reading) throws {
        guard row.origin == .manual, row.isValid else { throw LifeError.invalid }
        var next = data
        next.readings.removeAll { $0.id == row.id && $0.origin == .manual }
        next.readings.append(row)
        try persist(next)
    }
    func deleteWorkout(_ id: String) throws {
        var next = data
        next.activities.removeAll { $0.id == id && $0.origin == .manual }
        try persist(next)
    }
    func deleteReading(_ id: String) throws {
        var next = data
        next.readings.removeAll { $0.id == id && $0.origin == .manual }
        try persist(next)
    }
    func setTargets(_ targets: Targets) throws {
        var next = data
        next.targets = targets
        try persist(next)
    }
    func replaceImport(_ batch: HealthBatch, from origin: Origin) throws {
        guard origin != .manual, !batch.workouts.isEmpty || !batch.readings.isEmpty,
              batch.workouts.allSatisfy({ $0.origin == origin }), batch.readings.allSatisfy({ $0.origin == origin }) else { throw LifeError.noRecords }
        var next = data
        next.activities.removeAll { $0.origin == origin }
        next.readings.removeAll { $0.origin == origin }
        next.activities += batch.workouts
        next.readings += batch.readings
        if origin == .health { next.lastHealthRefresh = Date() } else { next.lastExportImport = Date() }
        try persist(next)
    }
    func clear(_ origin: Origin) throws {
        var next = data
        next.activities.removeAll { $0.origin == origin }
        next.readings.removeAll { $0.origin == origin }
        if origin == .health { next.lastHealthRefresh = nil }
        if origin == .export { next.lastExportImport = nil }
        try persist(next)
    }
    func backup() throws -> Data {
        guard !locked else { throw LifeError.readOnly }
        return try Self.encode(data)
    }
    func restore(_ bytes: Data) throws { try persist(Self.decode(bytes), restore: true) }
}

struct BackupFile: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var bytes: Data
    init(bytes: Data) { self.bytes = bytes }
    init(configuration: ReadConfiguration) throws {
        guard let bytes = configuration.file.regularFileContents else { throw LifeError.invalid }
        self.bytes = bytes
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: bytes)
    }
}
