import Combine
import Foundation
import HealthKit
import Security

enum SyncFailure: Error { case invalidSettings, storage, rejected, unavailable, invalidAnchor }

struct Connection: Codable {
    let server: URL
    let token: String

    init(server: String, token: String) throws {
        guard let components = URLComponents(string: server),
              components.scheme == "https", components.host != nil,
              components.user == nil, components.password == nil,
              components.query == nil, components.fragment == nil,
              components.path == "" || components.path == "/",
              let url = components.url,
              token.count == 64, token.utf8.allSatisfy({
                  (48...57).contains($0) || (65...70).contains($0) || (97...102).contains($0)
              }) else { throw SyncFailure.invalidSettings }
        self.server = url
        self.token = token
    }
}

enum Vault {
    static func query(_ key: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "LifeOS.Health", kSecAttrAccount as String: key]
    }
    static func read(_ key: String) throws -> Data? {
        var q = query(key)
        q[kSecReturnData as String] = true
        var item: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = item as? Data else { throw SyncFailure.storage }
        return data
    }
    static func write(_ data: Data, key: String) throws {
        let q = query(key)
        let update = [kSecValueData as String: data]
        let status = SecItemUpdate(q as CFDictionary, update as CFDictionary)
        if status == errSecItemNotFound {
            var insert = q
            insert[kSecValueData as String] = data
            insert[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            guard SecItemAdd(insert as CFDictionary, nil) == errSecSuccess else { throw SyncFailure.storage }
        } else if status != errSecSuccess { throw SyncFailure.storage }
    }
    static func remove(_ key: String) throws {
        let status = SecItemDelete(query(key) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw SyncFailure.storage }
    }
}

struct Sample: Encodable {
    let sample_id: String
    let kind: String
    let started_at: String
    let ended_at: String
    var value: Double? = nil
    var activity: String? = nil
    var duration_s: Double? = nil
    var distance_m: Double? = nil
    var calories: Double? = nil
    var avg_bpm: Double? = nil
}
struct Batch: Encodable {
    let samples: [Sample]
    let deleted: [String]
}

final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor
final class HealthSync: ObservableObject {
    static let shared = HealthSync()
    @Published private(set) var connected = false
    @Published private(set) var busy = false
    @Published private(set) var status = "Not connected"

    private let store = HKHealthStore()
    private let session = URLSession(configuration: .ephemeral, delegate: NoRedirect(), delegateQueue: nil)
    private var observers: [HKObserverQuery] = []
    private var running: Task<Bool, Error>?
    private let types: [(String, HKSampleType)] = [
        ("workout", HKObjectType.workoutType()),
        ("weight", HKQuantityType(.bodyMass)),
        ("heart_rate", HKQuantityType(.heartRate)),
        ("resting_heart_rate", HKQuantityType(.restingHeartRate))
    ]

    private func connection() throws -> Connection? {
        guard let data = try Vault.read("connection") else { return nil }
        return try JSONDecoder().decode(Connection.self, from: data)
    }

    func restore() {
        guard HKHealthStore.isHealthDataAvailable() else { status = "Health unavailable"; return }
        do {
            connected = try connection() != nil
            if connected {
                status = "Connected. Sync to import records."
                observe()
            }
        } catch { status = "Secure storage unavailable" }
    }

    func connect(server: String, token: String) async {
        guard !busy, !connected else { return }
        busy = true
        defer { busy = false }
        do {
            guard HKHealthStore.isHealthDataAvailable() else { throw SyncFailure.unavailable }
            let config = try Connection(server: server, token: token)
            try await store.requestAuthorization(toShare: [], read: Set(types.map { $0.1 as HKObjectType }))
            // Verify the server and token before retaining them.
            try await send(Batch(samples: [], deleted: []), config: config)
            for (kind, _) in types { try Vault.remove("anchor." + kind) }
            try Vault.write(JSONEncoder().encode(config), key: "connection")
            connected = true
            observe()
            status = "Connected. Sync to import records."
        } catch { status = "Connection failed. Check HTTPS, token and Health permissions." }
    }

    func disconnect() async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do {
            try Vault.remove("connection")
            connected = false
            for observer in observers { store.stop(observer) }
            observers.removeAll()
            for (kind, type) in types {
                try? await store.disableBackgroundDelivery(for: type)
                try Vault.remove("anchor." + kind)
            }
            status = "Not connected"
        } catch { status = "Disconnect failed. Revoke the server token." }
    }

    private func observe() {
        guard observers.isEmpty else { return }
        for (_, type) in types {
            let query = HKObserverQuery(sampleType: type, predicate: nil) { _, completion, error in
                Task { @MainActor in
                    defer { completion() }
                    guard error == nil else { return }
                    await self.syncNow()
                }
            }
            observers.append(query)
            store.execute(query)
            Task {
                do { try await store.enableBackgroundDelivery(for: type, frequency: .hourly) }
                catch { status = "Background delivery unavailable; use Sync now." }
            }
        }
    }

    func syncNow() async {
        if let running { _ = try? await running.value; return }
        guard connected, !busy else { return }
        busy = true
        let task = Task {
            guard let config = try connection() else { throw SyncFailure.unavailable }
            var complete = true
            for (kind, type) in types {
                let finished = try await sync(kind: kind, type: type, config: config)
                if !finished { complete = false }
            }
            return complete
        }
        running = task
        defer { busy = false; running = nil }
        do {
            let complete = try await task.value
            status = complete ? "Sync completed. Only permitted records are available." : "Sync incomplete. Retry when online and unlocked."
        } catch {
            status = "Sync incomplete. Retry when online and unlocked."
        }
    }

    private func sync(kind: String, type: HKSampleType, config: Connection) async throws -> Bool {
        let key = "anchor." + kind
        var anchor: HKQueryAnchor?
        if let data = try Vault.read(key) {
            guard let saved = try NSKeyedUnarchiver.unarchivedObject(ofClass: HKQueryAnchor.self, from: data)
            else { throw SyncFailure.invalidAnchor }
            anchor = saved
        }
        // Bounded per invocation; the next observer or foreground sync resumes.
        for _ in 0..<10 {
            let page: ([HKSample], [HKDeletedObject], HKQueryAnchor) = try await withCheckedThrowingContinuation { continuation in
                let query = HKAnchoredObjectQuery(type: type, predicate: nil, anchor: anchor, limit: 200) {
                    _, samples, deleted, next, error in
                    if let error { continuation.resume(throwing: error); return }
                    guard let next else { continuation.resume(throwing: SyncFailure.invalidAnchor); return }
                    continuation.resume(returning: (samples ?? [], deleted ?? [], next))
                }
                store.execute(query)
            }
            let batch = Batch(samples: page.0.compactMap { convert($0, kind: kind) },
                              deleted: page.1.map { $0.uuid.uuidString.lowercased() })
            if !batch.samples.isEmpty || !batch.deleted.isEmpty {
                try await send(batch, config: config)
            }
            // Never advance the cursor before the server acknowledges the batch.
            try Vault.write(NSKeyedArchiver.archivedData(withRootObject: page.2, requiringSecureCoding: true), key: key)
            anchor = page.2
            if page.0.isEmpty && page.1.isEmpty { return true }
        }
        return false
    }

    private func convert(_ sample: HKSample, kind: String) -> Sample? {
        let date = ISO8601DateFormatter()
        var record = Sample(sample_id: sample.uuid.uuidString.lowercased(), kind: kind,
                            started_at: date.string(from: sample.startDate),
                            ended_at: date.string(from: sample.endDate))
        if let workout = sample as? HKWorkout {
            switch workout.workoutActivityType {
            case .walking: record.activity = "walk"
            case .running: record.activity = "run"
            case .cycling: record.activity = "cycle"
            default: record.activity = "other"
            }
            record.duration_s = workout.duration
            record.distance_m = workout.totalDistance?.doubleValue(for: .meter())
            record.calories = workout.totalEnergyBurned?.doubleValue(for: .kilocalorie())
            record.avg_bpm = workout.statistics(for: HKQuantityType(.heartRate))?
                .averageQuantity()?.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
        } else if let quantity = sample as? HKQuantitySample {
            record.value = quantity.quantity.doubleValue(for: kind == "weight" ? .gramUnit(with: .kilo) :
                HKUnit.count().unitDivided(by: .minute()))
        } else { return nil }
        return record
    }

    private func send(_ batch: Batch, config: Connection) async throws {
        var request = URLRequest(url: config.server.appendingPathComponent("api/health/sync"))
        request.httpMethod = "POST"
        request.timeoutInterval = 25
        request.setValue("Bearer " + config.token, forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.httpBody = try JSONEncoder().encode(batch)
        let (_, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
            throw SyncFailure.rejected
        }
    }
}
