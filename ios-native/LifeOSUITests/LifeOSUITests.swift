import XCTest

final class LifeOSUITests: XCTestCase {
    @MainActor
    func testNativeFitnessFlow() throws {
        let app = XCUIApplication()
        app.launchArguments = ["--lifeos-ui-test", "-lifeos.language", "en", "-lifeos.source", "manual"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Your fitness"].waitForExistence(timeout: 20))
        app.tabBars.buttons["Activity"].tap()
        let add = app.buttons["addActivity"]
        XCTAssertTrue(add.waitForExistence(timeout: 10))
        add.tap()
        let minutes = app.textFields["minutesField"]
        XCTAssertTrue(minutes.waitForExistence(timeout: 10))
        minutes.tap(); minutes.typeText("30")
        let km = app.textFields["distanceField"]
        km.tap(); km.typeText("2.4")
        app.buttons["saveWorkout"].tap()
        XCTAssertTrue(app.descendants(matching: .any).matching(identifier: "workoutRow").firstMatch.waitForExistence(timeout: 10))
        capture(app, "activity")
        app.tabBars.buttons["Body"].tap()
        app.buttons["addReading"].tap()
        let weight = app.textFields["weightField"]
        XCTAssertTrue(weight.waitForExistence(timeout: 10))
        weight.tap(); weight.typeText("70")
        app.buttons["saveReading"].tap()
        XCTAssertTrue(app.buttons["addReading"].waitForExistence(timeout: 10))
        capture(app, "body")
        app.tabBars.buttons["Goals"].tap()
        XCTAssertTrue(app.buttons["saveGoals"].waitForExistence(timeout: 10))
        app.buttons["saveGoals"].tap()
        XCTAssertTrue(app.staticTexts["Targets saved"].waitForExistence(timeout: 10))
        capture(app, "goals")
        app.tabBars.buttons["Today"].tap()
        XCTAssertTrue(app.staticTexts["Your fitness"].waitForExistence(timeout: 10))
        capture(app, "dashboard")
        app.tabBars.buttons["Settings"].tap()
        XCTAssertTrue(app.descendants(matching: .any).matching(identifier: "languagePicker").firstMatch.waitForExistence(timeout: 10))
        capture(app, "settings")
    }
    @MainActor
    func testArabicDashboard() throws {
        let app = XCUIApplication()
        app.launchArguments = ["--lifeos-ui-test", "-lifeos.language", "ar", "-lifeos.source", "manual"]
        app.launch()
        XCTAssertTrue(app.staticTexts["لياقتك"].waitForExistence(timeout: 20))
        capture(app, "dashboard-ar")
    }
    private func capture(_ app: XCUIApplication, _ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
}
