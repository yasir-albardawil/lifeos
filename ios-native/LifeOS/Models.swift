import Foundation

enum Origin: String, Codable, CaseIterable, Identifiable {
    case manual, health, export
    var id: String { rawValue }
    var label: String {
        switch self {
        case .manual: return "Manual"
        case .health: return "Apple Health"
        case .export: return "Health export"
        }
    }
}

enum WorkoutKind: String, Codable, CaseIterable, Identifiable {
    case walking, running, cycling, strength, other
    var id: String { rawValue }
    var label: String { rawValue.capitalized }
    var symbol: String {
        switch self {
        case .walking: return "figure.walk"
        case .running: return "figure.run"
        case .cycling: return "figure.outdoor.cycle"
        case .strength: return "dumbbell"
        case .other: return "figure.mixed.cardio"
        }
    }
}

struct Workout: Codable, Identifiable, Equatable {
    var id: String = UUID().uuidString
    var origin: Origin = .manual
    var kind: WorkoutKind = .walking
    var date: Date = Date()
    var minutes: Double = 0
    var km: Double = 0
    var calories: Double?
    var bpm: Double?
    var note: String = ""
    var isValid: Bool {
        date.timeIntervalSinceReferenceDate.isFinite && (0.01...14400).contains(minutes)
            && (0...2000).contains(km) && validOptional(calories, 0...100000)
            && validOptional(bpm, 1...400) && note.count <= 2000 && !id.isEmpty
    }
    var speed: Double? { km > 0 && minutes > 0 ? km * 60 / minutes : nil }
    var pace: Double? { km > 0 ? minutes / km : nil }
}

struct Reading: Codable, Identifiable, Equatable {
    var id: String = UUID().uuidString
    var origin: Origin = .manual
    var date: Date = Date()
    var weight: Double?
    var waist: Double?
    var restingBPM: Double?
    var systolic: Double?
    var diastolic: Double?
    var glucose: Double?
    var sleepHours: Double?
    var steps: Double?
    var isValid: Bool {
        let values = [weight, waist, restingBPM, systolic, diastolic, glucose, sleepHours, steps]
        return !id.isEmpty && date.timeIntervalSinceReferenceDate.isFinite &&
            values.contains { $0 != nil } && validOptional(weight, 0.1...1000)
            && validOptional(waist, 0.1...500) && validOptional(restingBPM, 1...400)
            && validOptional(systolic, 1...400) && validOptional(diastolic, 1...400)
            && ((systolic == nil) == (diastolic == nil))
            && validOptional(glucose, 1...2000) && validOptional(sleepHours, 0...24)
            && validOptional(steps, 0...1000000)
    }
}

private func validOptional(_ number: Double?, _ range: ClosedRange<Double>) -> Bool {
    guard let number else { return true }
    return number.isFinite && range.contains(number)
}

struct Targets: Codable, Equatable {
    var weeklyMinutes: Double = 150
    var weeklyKM: Double = 15
    var isValid: Bool {
        (1...10080).contains(weeklyMinutes) && (0.1...2000).contains(weeklyKM)
    }
}

struct LifeData: Codable, Equatable {
    var version = 1
    var activities: [Workout] = []
    var readings: [Reading] = []
    var targets = Targets()
    var lastHealthRefresh: Date?
    var lastExportImport: Date?
    var isValid: Bool {
        version == 1 && targets.isValid
            && activities.count <= 200000 && readings.count <= 300000
            && activities.allSatisfy(\.isValid) && readings.allSatisfy(\.isValid)
            && Set(activities.map(\.id)).count == activities.count
            && Set(readings.map(\.id)).count == readings.count
    }
}

struct HealthBatch {
    var workouts: [Workout] = []
    var readings: [Reading] = []
}

struct DayPoint: Identifiable {
    var date: Date
    var minutes: Double
    var km: Double
    var id: Date { date }
}

struct Metrics {
    var workouts: [Workout]
    var readings: [Reading]
    var calendar = Calendar.current
    var now = Date()
    var weekStart: Date { calendar.date(byAdding: .day, value: -6, to: calendar.startOfDay(for: now)) ?? now }
    var thisWeek: [Workout] { workouts.filter { $0.date >= weekStart && $0.date <= now } }
    var weeklyMinutes: Double { thisWeek.reduce(0) { $0 + $1.minutes } }
    var weeklyKM: Double { thisWeek.reduce(0) { $0 + $1.km } }
    var walkingPace: Double? {
        let rows = thisWeek.filter { $0.kind == .walking && $0.km > 0 }
        let km = rows.reduce(0) { $0 + $1.km }
        return km > 0 ? rows.reduce(0) { $0 + $1.minutes } / km : nil
    }
    func latest(_ key: KeyPath<Reading, Double?>) -> Double? {
        readings.sorted { $0.date > $1.date }.compactMap { $0[keyPath: key] }.first
    }
    var points: [DayPoint] {
        (0..<7).compactMap { index in
            guard let date = calendar.date(byAdding: .day, value: index, to: weekStart) else { return nil }
            let rows = thisWeek.filter { calendar.isDate($0.date, inSameDayAs: date) }
            return DayPoint(date: date, minutes: rows.reduce(0) { $0 + $1.minutes }, km: rows.reduce(0) { $0 + $1.km })
        }
    }
    static func paceLabel(_ value: Double?) -> String {
        guard let value, value.isFinite, value >= 0, value <= 10000 else { return "—" }
        let seconds = Int((value * 60).rounded())
        return String(format: "%d:%02d", seconds / 60, seconds % 60)
    }
    static func sleepHours(_ intervals: [DateInterval], on day: Date, calendar: Calendar = .current) -> Double {
        guard let range = calendar.dateInterval(of: .day, for: day) else { return 0 }
        let pieces = intervals.compactMap { interval -> DateInterval? in
            let start = max(interval.start, range.start), end = min(interval.end, range.end)
            return end > start ? DateInterval(start: start, end: end) : nil
        }.sorted { $0.start < $1.start }
        var merged: [DateInterval] = []
        for interval in pieces {
            if let last = merged.last, interval.start <= last.end {
                merged[merged.count - 1] = DateInterval(start: last.start, end: max(last.end, interval.end))
            } else { merged.append(interval) }
        }
        return merged.reduce(0) { $0 + $1.duration } / 3600
    }
}
