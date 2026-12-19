import XCTest
@testable import LifeOSHealth

final class SyncTests: XCTestCase {
    private let token = String(repeating: "a", count: 64)

    func testConnectionRequiresTLSAndNoEmbeddedCredentials() throws {
        XCTAssertNoThrow(try Connection(server: "https://example.test", token: token))
        XCTAssertThrowsError(try Connection(server: "http://example.test", token: token))
        XCTAssertThrowsError(try Connection(server: "https://user:password@example.test", token: token))
        XCTAssertThrowsError(try Connection(server: "https://example.test?key=value", token: token))
        XCTAssertThrowsError(try Connection(server: "https://example.test", token: "short"))
    }

    func testBatchOmitsMissingMetrics() throws {
        let sample = Sample(sample_id: "12345678-1234-4321-9876-123456789abc",
                            kind: "weight", started_at: "2026-01-01T10:00:00Z",
                            ended_at: "2026-01-01T10:00:00Z", value: 70)
        let batch = Batch(samples: [sample], deleted: [])
        let data = try JSONEncoder().encode(batch)
        let decoded = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        let samples = try XCTUnwrap(decoded["samples"] as? [[String: Any]])
        XCTAssertEqual(samples.first?["value"] as? Double, 70)
        XCTAssertNil(samples.first?["avg_bpm"])
    }
}
