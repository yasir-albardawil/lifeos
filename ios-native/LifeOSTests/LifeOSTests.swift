import XCTest
@testable import LifeOS

final class LifeOSTests: XCTestCase {
    func testWeightedPaceAndWeekBoundary() {
        let now = Date(), calendar = Calendar.current
        let a = Workout(kind: .walking, date: now.addingTimeInterval(-3600), minutes: 30, km: 2)
        let b = Workout(kind: .walking, date: now.addingTimeInterval(-7200), minutes: 10, km: 2)
        let c = Workout(kind: .running, date: now.addingTimeInterval(-3600), minutes: 20, km: 4)
        let old = Workout(date: calendar.date(byAdding: .day, value: -8, to: now)!, minutes: 100, km: 20)
        let m = Metrics(workouts: [a, b, c, old], readings: [], now: now)
        XCTAssertEqual(m.weeklyMinutes, 60)
        XCTAssertEqual(m.weeklyKM, 8)
        XCTAssertEqual(m.walkingPace, 10)
        XCTAssertEqual(Metrics.paceLabel(10.25), "10:15")
        XCTAssertEqual(m.points.reduce(0) { $0 + $1.minutes }, 60)
    }
    func testSleepMergesOverlappingSourcesAndSplitsAtMidnight() {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        let day = calendar.startOfDay(for: Date())
        let a = DateInterval(start: day.addingTimeInterval(-3600), end: day.addingTimeInterval(4 * 3600))
        let b = DateInterval(start: day.addingTimeInterval(2 * 3600), end: day.addingTimeInterval(6 * 3600))
        XCTAssertEqual(Metrics.sleepHours([a, b], on: day, calendar: calendar), 6, accuracy: 0.001)
    }
    func testValidationAndLocalizedNumericInput() {
        XCTAssertNil(parseNumber("12abc"))
        XCTAssertEqual(parseNumber("١٠٫٥"), 10.5)
        XCTAssertEqual(parseNumber("4,2"), 4.2)
        XCTAssertFalse(Workout(minutes: -1, km: 2).isValid)
        XCTAssertFalse(Reading(systolic: 120).isValid)
        XCTAssertTrue(Reading(systolic: 120, diastolic: 80).isValid)
        XCTAssertFalse(Reading().isValid)
    }
    @MainActor
    func testStorePersistenceEditingDeletionAndBackup() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let file = directory.appendingPathComponent("store.json")
        let store = LifeStore(file: file)
        var item = Workout(minutes: 43, km: 4.2)
        try store.saveWorkout(item)
        item.km = 5
        try store.saveWorkout(item)
        try store.saveReading(Reading(weight: 70))
        try store.setTargets(Targets(weeklyMinutes: 200, weeklyKM: 20))
        let reloaded = LifeStore(file: file)
        XCTAssertEqual(reloaded.workouts(.manual).count, 1)
        XCTAssertEqual(reloaded.workouts(.manual).first?.km, 5)
        XCTAssertEqual(reloaded.readings(.manual).first?.weight, 70)
        XCTAssertEqual(reloaded.data.targets.weeklyMinutes, 200)
        let backup = try reloaded.backup()
        try reloaded.deleteWorkout(item.id)
        XCTAssertTrue(reloaded.workouts(.manual).isEmpty)
        try reloaded.restore(backup)
        XCTAssertEqual(reloaded.workouts(.manual).count, 1)
        XCTAssertThrowsError(try reloaded.restore(Data("bad".utf8)))
        XCTAssertEqual(reloaded.workouts(.manual).count, 1)
    }
    @MainActor
    func testSnapshotDeduplicationAndSeparation() async throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = LifeStore(file: directory.appendingPathComponent("store.json"))
        try store.saveWorkout(Workout(minutes: 30, km: 2))
        let batch = HealthBatch(workouts: [Workout(id: "health:fixture", origin: .health, minutes: 30, km: 2)])
        try store.replaceImport(batch, from: .health)
        try store.replaceImport(batch, from: .health)
        XCTAssertEqual(store.workouts(.health).count, 1)
        XCTAssertEqual(store.workouts(.manual).count, 1)
        XCTAssertThrowsError(try store.replaceImport(HealthBatch(), from: .health))
        XCTAssertEqual(store.workouts(.health).count, 1)
        try store.clear(.health)
        XCTAssertEqual(store.workouts(.manual).count, 1)
        XCTAssertTrue(store.workouts(.health).isEmpty)
    }
    func testXMLImportAndDuplicateRecords() throws {
        let xml = """
        <?xml version="1.0"?>
        <HealthData>
          <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Synthetic" unit="kg" value="70" startDate="2026-01-01 10:00:00 +0000" endDate="2026-01-01 10:00:00 +0000"/>
          <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Synthetic" unit="kg" value="70" startDate="2026-01-01 10:00:00 +0000" endDate="2026-01-01 10:00:00 +0000"/>
          <Workout workoutActivityType="HKWorkoutActivityTypeWalking" sourceName="Synthetic" duration="30" durationUnit="min" startDate="2026-01-01 09:00:00 +0000" endDate="2026-01-01 09:30:00 +0000">
            <WorkoutStatistics type="HKQuantityTypeIdentifierDistanceWalkingRunning" sum="2" unit="km"/>
            <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" average="120" unit="count/min"/>
          </Workout>
        </HealthData>
        """
        let batch = try HealthExport.parse(Data(xml.utf8))
        XCTAssertEqual(batch.workouts.count, 1)
        XCTAssertEqual(batch.workouts.first?.km, 2)
        XCTAssertEqual(batch.workouts.first?.bpm, 120)
        XCTAssertEqual(batch.readings.count, 1)
        XCTAssertEqual(batch.readings.first?.weight, 70)
        XCTAssertEqual(try HealthExport.parse(Data(xml.utf8)).readings.first?.id, batch.readings.first?.id)
    }
}
