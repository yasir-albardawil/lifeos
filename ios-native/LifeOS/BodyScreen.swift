import SwiftUI
import Charts

enum Trend: String, CaseIterable, Identifiable {
    case weight, resting, sleep, steps, glucose
    var id: String { rawValue }
    var title: String {
        switch self {
        case .weight: return "Weight"
        case .resting: return "Resting heart rate"
        case .sleep: return "Sleep"
        case .steps: return "Steps"
        case .glucose: return "Blood sugar"
        }
    }
    var key: KeyPath<Reading, Double?> {
        switch self {
        case .weight: return \.weight
        case .resting: return \.restingBPM
        case .sleep: return \.sleepHours
        case .steps: return \.steps
        case .glucose: return \.glucose
        }
    }
}
struct BodyScreen: View {
    @ObservedObject var store: LifeStore
    @Binding var source: Origin
    @State private var editor: Reading?
    @State private var trend = Trend.weight
    @State private var remove: Reading?
    @State private var error = false
    private var rows: [Reading] { store.readings(source) }
    private var metrics: Metrics { Metrics(workouts: [], readings: rows) }
    private var pressure: String {
        if let row = rows.first(where: { $0.systolic != nil && $0.diastolic != nil }) {
            return formatted(row.systolic, digits: 0) + "/" + formatted(row.diastolic, digits: 0)
        }
        return "—"
    }
    private var trendRows: [Reading] {
        Array(rows.filter { $0[keyPath: trend.key] != nil }.prefix(30).reversed())
    }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                StorageBanner(store: store)
                SourcePicker(source: $source)
                Text("Latest readings").font(.headline)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 145), spacing: 12)], spacing: 12) {
                    MetricTile(title: "Weight", value: formatted(metrics.latest(\.weight)), unit: "kg", symbol: "scalemass")
                    MetricTile(title: "Waist", value: formatted(metrics.latest(\.waist)), unit: "cm", symbol: "ruler")
                    MetricTile(title: "Resting heart rate", value: formatted(metrics.latest(\.restingBPM), digits: 0), unit: "bpm", symbol: "heart")
                    MetricTile(title: "Blood pressure", value: pressure, unit: "mmHg", symbol: "waveform.path.ecg")
                    MetricTile(title: "Blood sugar", value: formatted(metrics.latest(\.glucose), digits: 0), unit: "mg/dL", symbol: "drop")
                    MetricTile(title: "Sleep", value: formatted(metrics.latest(\.sleepHours)), unit: "h", symbol: "bed.double")
                    MetricTile(title: "Steps", value: formatted(metrics.latest(\.steps), digits: 0), unit: "steps", symbol: "shoeprints.fill")
                }
                Text("Recorded measurements only. Not a diagnosis.").font(.caption).foregroundStyle(.secondary)
                Panel {
                    HStack {
                        Text("Trends").font(.headline)
                        Spacer()
                        Picker("Metric", selection: $trend) {
                            ForEach(Trend.allCases) { value in Text(LocalizedStringKey(value.title)).tag(value) }
                        }.pickerStyle(.menu)
                    }
                    if trendRows.isEmpty {
                        Text("No readings for this metric.").font(.subheadline).foregroundStyle(.secondary)
                    } else {
                        Chart(trendRows) { row in
                            if let value = row[keyPath: trend.key] {
                                LineMark(x: .value("Date", row.date), y: .value("Value", value))
                                    .foregroundStyle(Palette.accent)
                                PointMark(x: .value("Date", row.date), y: .value("Value", value))
                                    .foregroundStyle(Palette.accent)
                            }
                        }.chartYScale(domain: .automatic(includesZero: false)).frame(height: 200)
                        Text("Latest 30 readings • vertical scale is relative to values.").font(.caption).foregroundStyle(.secondary)
                    }
                }
                Panel {
                    Text("Measurement history").font(.headline)
                    if rows.isEmpty { Text("No measurements yet").font(.subheadline).foregroundStyle(.secondary) }
                    ForEach(rows.prefix(100)) { item in
                        HStack(alignment: .top) {
                            ReadingRow(item: item)
                            if item.origin == .manual {
                                Menu {
                                    Button("Edit") { editor = item }
                                    Button("Delete", role: .destructive) { remove = item }
                                } label: { Image(systemName: "ellipsis.circle").font(.title3) }
                                .accessibilityLabel("Measurement actions")
                            }
                        }
                        Divider()
                    }
                    if rows.count > 100 {
                        Text("Showing the latest 100 entries. The backup includes every saved record.").font(.caption).foregroundStyle(.secondary)
                    }
                }
            }.padding(16)
        }.background(Palette.background).navigationTitle("Body")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button { editor = Reading() } label: { Label("Add measurement", systemImage: "plus") }
                        .accessibilityIdentifier("addReading").disabled(store.locked)
                }
            }
            .sheet(item: $editor) { item in ReadingEditor(item: item) { row in try store.saveReading(row); source = .manual } }
            .confirmationDialog("Delete measurement?", isPresented: Binding(get: { remove != nil }, set: { if !$0 { remove = nil } })) {
                Button("Delete", role: .destructive) {
                    if let item = remove { do { try store.deleteReading(item.id) } catch { self.error = true } }
                    remove = nil
                }
            }.alert("Unable to save changes.", isPresented: $error) { Button("OK", role: .cancel) {} }
    }
}
struct ReadingRow: View {
    let item: Reading
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(item.date, format: .dateTime.day().month(.abbreviated).year()).font(.caption.weight(.semibold)).foregroundStyle(.secondary)
            if let n = item.weight { value("Weight", n, "kg") }
            if let n = item.waist { value("Waist", n, "cm") }
            if let n = item.restingBPM { value("Resting heart rate", n, "bpm") }
            if let s = item.systolic, let d = item.diastolic {
                HStack { Text("Blood pressure"); Spacer(); Text(formatted(s, digits: 0) + "/" + formatted(d, digits: 0) + " mmHg").monospacedDigit() }
            }
            if let n = item.glucose { value("Blood sugar", n, "mg/dL") }
            if let n = item.sleepHours { value("Sleep", n, "h") }
            if let n = item.steps { value("Steps", n, "") }
        }.font(.subheadline).frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 3)
    }
    private func value(_ name: LocalizedStringKey, _ number: Double, _ unit: String) -> some View {
        HStack { Text(name); Spacer(); Text(formatted(number) + " " + unit).monospacedDigit() }
    }
}
struct ReadingEditor: View {
    @Environment(\.dismiss) private var dismiss
    @State private var row: Reading
    @State private var weight: String
    @State private var waist: String
    @State private var pulse: String
    @State private var systolic: String
    @State private var diastolic: String
    @State private var glucose: String
    @State private var sleep: String
    @State private var steps: String
    @State private var error = false
    let save: (Reading) throws -> Void
    init(item: Reading, save: @escaping (Reading) throws -> Void) {
        _row = State(initialValue: item); _weight = State(initialValue: editText(item.weight))
        _waist = State(initialValue: editText(item.waist)); _pulse = State(initialValue: editText(item.restingBPM))
        _systolic = State(initialValue: editText(item.systolic)); _diastolic = State(initialValue: editText(item.diastolic))
        _glucose = State(initialValue: editText(item.glucose)); _sleep = State(initialValue: editText(item.sleepHours))
        _steps = State(initialValue: editText(item.steps)); self.save = save
    }
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DatePicker("Date", selection: $row.date)
                    Text("Enter only values you measured. All readings are optional.").font(.caption).foregroundStyle(.secondary)
                }
                Section("Body") {
                    TextField("Weight (kg)", text: $weight).keyboardType(.decimalPad).accessibilityIdentifier("weightField")
                    TextField("Waist (cm)", text: $waist).keyboardType(.decimalPad)
                    TextField("Resting heart rate (bpm)", text: $pulse).keyboardType(.decimalPad)
                }
                Section("Blood pressure and sugar") {
                    TextField("Systolic (mmHg)", text: $systolic).keyboardType(.decimalPad)
                    TextField("Diastolic (mmHg)", text: $diastolic).keyboardType(.decimalPad)
                    TextField("Blood sugar (mg/dL)", text: $glucose).keyboardType(.decimalPad)
                }
                Section("Daily wellbeing") {
                    TextField("Sleep (hours)", text: $sleep).keyboardType(.decimalPad)
                    TextField("Steps", text: $steps).keyboardType(.numberPad)
                }
            }.navigationTitle("Measurement").navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) { Button("Save", action: submit).accessibilityIdentifier("saveReading") }
                }.alert("Enter a valid measurement.", isPresented: $error) { Button("OK", role: .cancel) {} }
        }
    }
    private func submit() {
        guard [weight, waist, pulse, systolic, diastolic, glucose, sleep, steps].allSatisfy({ $0.isEmpty || parseNumber($0) != nil }) else {
            error = true; return
        }
        row.weight = parseNumber(weight); row.waist = parseNumber(waist); row.restingBPM = parseNumber(pulse)
        row.systolic = parseNumber(systolic); row.diastolic = parseNumber(diastolic); row.glucose = parseNumber(glucose)
        row.sleepHours = parseNumber(sleep); row.steps = parseNumber(steps)
        do { try save(row); dismiss() } catch { self.error = true }
    }
}
