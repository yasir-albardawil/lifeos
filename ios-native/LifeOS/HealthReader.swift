import Foundation
import SwiftUI
#if !OFFLINE_ONLY
import HealthKit
#endif

@MainActor
final class HealthReader: ObservableObject {
    @Published private(set) var busy = false
    @Published private(set) var state = "Not connected"
    #if !OFFLINE_ONLY
    private lazy var health = HKHealthStore()
    var available: Bool { HKHealthStore.isHealthDataAvailable() }
    #else
    var available: Bool { false }
    #endif

    @discardableResult
    func refresh(into store: LifeStore, ask: Bool) async -> Bool {
        guard !busy else { return false }
        guard available else { state = "Apple Health unavailable"; return false }
        busy = true
        defer { busy = false }
        #if !OFFLINE_ONLY
        do {
            if ask {
                let types: Set<HKObjectType> = [
                    HKObjectType.workoutType(), HKQuantityType(.bodyMass), HKQuantityType(.restingHeartRate),
                    HKQuantityType(.heartRate), HKQuantityType(.stepCount), HKCategoryType(.sleepAnalysis)
                ]
                try await health.requestAuthorization(toShare: [], read: types)
            }
            let batch = try await read()
            guard !batch.workouts.isEmpty || !batch.readings.isEmpty else {
                state = "No available Health records. Check your permissions."
                return false
            }
            try store.replaceImport(batch, from: .health)
            state = "Health snapshot updated"
            return true
        } catch {
            state = "Health refresh failed. Previous records retained."
            return false
        }
        #else
        state = "Apple Health unavailable"
        return false
        #endif
    }

    #if !OFFLINE_ONLY
    private func samples(_ type: HKSampleType, since: Date, until: Date, limit: Int) async throws -> [HKSample] {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<[HKSample], Error>) in
            let query = HKSampleQuery(sampleType: type,
                predicate: HKQuery.predicateForSamples(withStart: since, end: until, options: []),
                limit: limit, sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: false)]) { _, rows, error in
                    if let error { continuation.resume(throwing: error) }
                    else { continuation.resume(returning: rows ?? []) }
                }
            health.execute(query)
        }
    }
    private func stepDays(since: Date, until: Date, calendar: Calendar) async throws -> [Reading] {
        try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<[Reading], Error>) in
            let query = HKStatisticsCollectionQuery(quantityType: HKQuantityType(.stepCount),
                quantitySamplePredicate: HKQuery.predicateForSamples(withStart: since, end: until, options: []),
                options: .cumulativeSum, anchorDate: calendar.startOfDay(for: since),
                intervalComponents: DateComponents(day: 1))
            query.initialResultsHandler = { _, collection, error in
                if let error { continuation.resume(throwing: error); return }
                var results: [Reading] = []
                collection?.enumerateStatistics(from: since, to: until) { stats, _ in
                    if let count = stats.sumQuantity()?.doubleValue(for: .count()) {
                        var row = Reading(id: "health:steps:\(stats.startDate.timeIntervalSince1970)", origin: .health, date: stats.startDate)
                        row.steps = count
                        if row.isValid { results.append(row) }
                    }
                }
                continuation.resume(returning: results)
            }
            health.execute(query)
        }
    }
    private func read() async throws -> HealthBatch {
        let now = Date(), calendar = Calendar.current
        let year = calendar.date(byAdding: .day, value: -365, to: now) ?? now
        let month = calendar.date(byAdding: .day, value: -29, to: calendar.startOfDay(for: now)) ?? now
        let bpmUnit = HKUnit.count().unitDivided(by: .minute())
        var output = HealthBatch()
        // All queries are read-only; a failure preserves the previous snapshot.
        let workouts = try await samples(HKObjectType.workoutType(), since: year, until: now, limit: 20000)
        for case let workout as HKWorkout in workouts {
            let kind: WorkoutKind
            switch workout.workoutActivityType {
            case .walking: kind = .walking
            case .running: kind = .running
            case .cycling: kind = .cycling
            case .traditionalStrengthTraining, .functionalStrengthTraining: kind = .strength
            default: kind = .other
            }
            let row = Workout(id: "health:" + workout.uuid.uuidString, origin: .health, kind: kind,
                date: workout.startDate, minutes: workout.duration / 60,
                km: workout.totalDistance?.doubleValue(for: .meterUnit(with: .kilo)) ?? 0,
                calories: workout.totalEnergyBurned?.doubleValue(for: .kilocalorie()),
                bpm: workout.statistics(for: HKQuantityType(.heartRate))?.averageQuantity()?.doubleValue(for: bpmUnit))
            if row.isValid { output.workouts.append(row) }
        }
        for (type, weight) in [(HKQuantityType(.bodyMass), true), (HKQuantityType(.restingHeartRate), false)] {
            let rows = try await samples(type, since: year, until: now, limit: 50000)
            for case let sample as HKQuantitySample in rows {
                var row = Reading(id: "health:" + sample.uuid.uuidString, origin: .health, date: sample.startDate)
                if weight { row.weight = sample.quantity.doubleValue(for: .gramUnit(with: .kilo)) }
                else { row.restingBPM = sample.quantity.doubleValue(for: bpmUnit) }
                if row.isValid { output.readings.append(row) }
            }
        }
        let sleep = try await samples(HKCategoryType(.sleepAnalysis), since: month, until: now, limit: 20000)
        let intervals = sleep.compactMap { raw -> DateInterval? in
            guard let item = raw as? HKCategorySample, [1, 3, 4, 5].contains(item.value), item.endDate > item.startDate else { return nil }
            return DateInterval(start: item.startDate, end: item.endDate)
        }
        for offset in 0..<30 {
            guard let day = calendar.date(byAdding: .day, value: offset, to: month) else { continue }
            let hours = Metrics.sleepHours(intervals, on: day, calendar: calendar)
            if hours > 0 {
                var row = Reading(id: "health:sleep:\(day.timeIntervalSince1970)", origin: .health, date: day)
                row.sleepHours = hours
                if row.isValid { output.readings.append(row) }
            }
        }
        output.readings += try await stepDays(since: month, until: now, calendar: calendar)
        return output
    }
    #endif
}
