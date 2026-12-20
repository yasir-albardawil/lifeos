import Foundation
import CryptoKit

// Parses only the supported record types. No network, entity loading or location routes.
final class HealthExport: NSObject, XMLParserDelegate {
    private var workouts: [String: Workout] = [:]
    private var readings: [String: Reading] = [:]
    private var sleep: [DateInterval] = []
    private var currentWorkout: Workout?
    private var sawRoot = false
    private var exceeded = false
    private let formatter: DateFormatter = {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy-MM-dd HH:mm:ss Z"
        return format
    }()

    static func parse(_ data: Data) throws -> HealthBatch {
        guard data.count <= 100 * 1024 * 1024 else { throw LifeError.tooLarge }
        let reader = HealthExport()
        let parser = XMLParser(data: data)
        parser.shouldResolveExternalEntities = false
        parser.delegate = reader
        guard parser.parse(), reader.sawRoot else {
            throw reader.exceeded ? LifeError.tooLarge : LifeError.invalid
        }
        reader.finishSleep()
        let batch = HealthBatch(workouts: Array(reader.workouts.values), readings: Array(reader.readings.values))
        guard !batch.workouts.isEmpty || !batch.readings.isEmpty else { throw LifeError.noRecords }
        return batch
    }
    private func identifier(_ parts: [String]) -> String {
        let joined = parts.map { "\($0.utf8.count):\($0)" }.joined()
        return "export:" + SHA256.hash(data: Data(joined.utf8)).map { String(format: "%02x", $0) }.joined()
    }
    private func scalar(_ value: String?) -> Double? {
        guard let value, let number = Double(value), number.isFinite else { return nil }
        return number
    }
    private func distance(_ value: Double, _ unit: String) -> Double? {
        switch unit {
        case "km": return value
        case "m": return value / 1000
        case "mi": return value * 1.609344
        default: return nil
        }
    }
    private func energy(_ value: Double, _ unit: String) -> Double? {
        switch unit {
        case "kcal", "Cal": return value
        case "kJ": return value / 4.184
        default: return nil
        }
    }
    private func workoutKind(_ type: String) -> WorkoutKind {
        switch type {
        case "HKWorkoutActivityTypeWalking": return .walking
        case "HKWorkoutActivityTypeRunning": return .running
        case "HKWorkoutActivityTypeCycling": return .cycling
        case "HKWorkoutActivityTypeTraditionalStrengthTraining", "HKWorkoutActivityTypeFunctionalStrengthTraining": return .strength
        default: return .other
        }
    }
    func parser(_ parser: XMLParser, didStartElement elementName: String, namespaceURI: String?, qualifiedName: String?, attributes a: [String: String]) {
        if elementName == "HealthData" { sawRoot = true; return }
        guard sawRoot else { return }
        if workouts.count + readings.count + sleep.count >= 200000 {
            exceeded = true; parser.abortParsing(); return
        }
        if elementName == "WorkoutStatistics", var workout = currentWorkout {
            if let type = a["type"], let unit = a["unit"] {
                if type.contains("Distance"), let value = scalar(a["sum"]), let km = distance(value, unit) { workout.km = km }
                if type == "HKQuantityTypeIdentifierActiveEnergyBurned", let value = scalar(a["sum"]) { workout.calories = energy(value, unit) }
                if type == "HKQuantityTypeIdentifierHeartRate", unit == "count/min", let value = scalar(a["average"]) { workout.bpm = value }
                currentWorkout = workout
            }
            return
        }
        guard let startString = a["startDate"], let start = formatter.date(from: startString) else { return }
        let endString = a["endDate"] ?? startString
        let source = a["sourceName"] ?? ""
        if elementName == "Workout" {
            let type = a["workoutActivityType"] ?? ""
            guard let duration = scalar(a["duration"]) else { return }
            let minutes: Double
            switch a["durationUnit"] ?? "min" {
            case "min": minutes = duration
            case "s": minutes = duration / 60
            case "hr", "h": minutes = duration * 60
            default: return
            }
            var row = Workout(id: identifier(["workout", type, startString, endString, source, String(minutes)]),
                              origin: .export, kind: workoutKind(type), date: start, minutes: minutes)
            if let d = scalar(a["totalDistance"]), let unit = a["totalDistanceUnit"] { row.km = distance(d, unit) ?? 0 }
            if let e = scalar(a["totalEnergyBurned"]), let unit = a["totalEnergyBurnedUnit"] { row.calories = energy(e, unit) }
            currentWorkout = row
        } else if elementName == "Record", let type = a["type"], let raw = a["value"] {
            if type == "HKCategoryTypeIdentifierSleepAnalysis" {
                let asleep = ["HKCategoryValueSleepAnalysisAsleep", "HKCategoryValueSleepAnalysisAsleepUnspecified",
                              "HKCategoryValueSleepAnalysisAsleepCore", "HKCategoryValueSleepAnalysisAsleepDeep", "HKCategoryValueSleepAnalysisAsleepREM"]
                if asleep.contains(raw), let end = formatter.date(from: endString), end > start, end.timeIntervalSince(start) <= 172800 {
                    sleep.append(DateInterval(start: start, end: end))
                }
                return
            }
            guard let value = scalar(raw), let unit = a["unit"] else { return }
            var row = Reading(id: identifier([type, startString, endString, source, raw, unit]), origin: .export, date: start)
            switch type {
            case "HKQuantityTypeIdentifierBodyMass":
                if unit == "kg" { row.weight = value }
                else if unit == "lb" { row.weight = value * 0.45359237 }
            case "HKQuantityTypeIdentifierRestingHeartRate":
                if unit == "count/min" { row.restingBPM = value }
            default: break
            }
            if row.isValid { readings[row.id] = row }
        }
    }
    func parser(_ parser: XMLParser, didEndElement elementName: String, namespaceURI: String?, qualifiedName: String?) {
        if elementName == "Workout", let workout = currentWorkout {
            if workout.isValid { workouts[workout.id] = workout }
            currentWorkout = nil
        }
    }
    private func finishSleep() {
        let calendar = Calendar.current
        var grouped: [Date: [DateInterval]] = [:]
        for interval in sleep {
            var day = calendar.startOfDay(for: interval.start)
            while day < interval.end {
                grouped[day, default: []].append(interval)
                guard let next = calendar.date(byAdding: .day, value: 1, to: day), next > day else { break }
                day = next
            }
        }
        for (day, intervals) in grouped {
            var row = Reading(id: "export:sleep:\(day.timeIntervalSince1970)", origin: .export, date: day)
            row.sleepHours = Metrics.sleepHours(intervals, on: day, calendar: calendar)
            if row.isValid { readings[row.id] = row }
        }
    }
}
